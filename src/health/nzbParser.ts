/**
 * NZB Parser
 *
 * Downloads NZB files and parses their XML content.
 * Extracts file lists, segment information, and optional passwords
 * from NZB metadata, URL patterns, and query parameters.
 */

import { isVideoFile, isCompressedArchive, isDiscImageFile, getVideoContainerType } from './fileClassifier.js';
import { parseStringPromise } from 'xml2js';
import { config } from '../config/index.js';
import { createHash } from 'node:crypto';
import { SearchSingleFlight } from '../parsers/searchSingleFlight.js';
import { SelectedGrabCooldown } from '../routes/selectedGrabCooldown.js';
import { rateLimitBackoffMs } from '../parsers/indexerBackoff.js';
import { proxyFetch, verifyProxyCircuit, ProxyCircuitAbortError } from '../proxy.js';
import type { NzbFile, NzbParseResult } from './types.js';
import { cacheNzbContent, getCachedNzbContent } from './nzbContentCache.js';

// Only coalesce identical non-proxy checks. Proxy-stamped requests must
// retain their original verification/routing contract.
const healthPayloadFlights = new SearchSingleFlight<string>();
const healthDownloadCooldown = new SelectedGrabCooldown();

/** Thrown when proxy IP changed between search and grab — grab must be skipped */
export class CircuitChangedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CircuitChangedError';
  }
}

/**
 * Download and parse an NZB file.
 * Extracts file list and optional password from NZB metadata.
 * `searchExitIp` is the proxy exit IP that was live when this candidate's
 * search ran. verifyProxyCircuit compares against it to detect search/grab
 * IP mismatch.
 */
export async function downloadAndParseNzb(nzbUrl: string, userAgent: string, indexerName?: string, searchExitIp?: string): Promise<NzbParseResult> {
  let nzbXml = getCachedNzbContent(nzbUrl);
  if (!nzbXml) {
    const share = config.proxyMode === 'disabled' && !searchExitIp;
    const download = async () => {
      // Recheck cache after joining the dispatch boundary.
      const cached = getCachedNzbContent(nzbUrl);
      if (cached) return cached;
      if (share && healthDownloadCooldown.until(nzbUrl) !== undefined)
        throw new Error('Health NZB download temporarily unavailable');
      // Keep proxy verification unchanged, including circuit-abort semantics.
      try {
        await verifyProxyCircuit(nzbUrl, 'health-check', indexerName, searchExitIp);
      } catch (err) {
        if (err instanceof ProxyCircuitAbortError) {
          console.warn(`🔒 [health-check] Skipping health check: ${err.message} (${new URL(nzbUrl).hostname})`);
          throw new CircuitChangedError(err.message);
        }
        throw err;
      }
      try {
        const response = await proxyFetch(nzbUrl, {
          headers: { 'User-Agent': userAgent },
          ...(share ? {signal:AbortSignal.timeout(120_000)} : {}),
        }, indexerName);
        const retryAfter = response.headers.get('retry-after');
        if (share && !response.ok) healthDownloadCooldown.failure(nzbUrl,response.status,undefined,retryAfter);
        const body = await response.text();
        if (share && !response.ok) healthDownloadCooldown.failure(nzbUrl,response.status,body.slice(0,8192),retryAfter);
        if (rateLimitBackoffMs(response.status,body.slice(0,8192),retryAfter) !== undefined) {
          if (share) healthDownloadCooldown.failure(nzbUrl,response.status,body.slice(0,8192),retryAfter);
          throw new Error('Health NZB download rate limited');
        }
        if (!response.ok) throw new Error(`Failed to download NZB: ${response.status}`);
        // Validate before admitting to the payload cache. A Newznab <error>
        // response is not an empty NZB and must never be classified as dead.
        await parseNzbXml(body,nzbUrl);
        cacheNzbContent(nzbUrl,body);
        return body;
      } catch (err) {
        if (share) healthDownloadCooldown.failure(nzbUrl);
        throw err;
      }
    };
    if (share) {
      const key = createHash('sha256').update(JSON.stringify([nzbUrl,userAgent,indexerName ?? null])).digest('hex');
      nzbXml = (await healthPayloadFlights.run(key,download)).value;
    } else {
      nzbXml = await download();
    }
  }
  return parseNzbXml(nzbXml,nzbUrl);
}

/**
 * Parse NZB XML that the caller already has in hand.
 *
 * Split out of downloadAndParseNzb so consumers holding a payload — the
 * Newznab t=get route, which must fetch the selected NZB anyway — can extract
 * password and file metadata without triggering another indexer request.
 * downloadAndParseNzb delegates here, so there is exactly one parser.
 */
export async function parseNzbXml(nzbXml: string, nzbUrl: string): Promise<NzbParseResult> {
  const parsed = await parseStringPromise(nzbXml);
  if (!parsed || !Object.prototype.hasOwnProperty.call(parsed, 'nzb')) {
    throw new Error('Response is not an NZB document');
  }

  // Extract password from NZB <head> metadata
  let password: string | undefined;
  const headMeta = parsed.nzb?.head?.[0]?.meta;
  if (Array.isArray(headMeta)) {
    for (const meta of headMeta) {
      if (meta.$?.type === 'password' || meta.$?.name === 'password') {
        password = typeof meta === 'string' ? meta : (meta._ || '');
        if (password) {
          console.log(`  [NZB parser] NZB contains password metadata`);
        }
      }
    }
  }

  // Check URL for password patterns: {{password}} or password=xxx
  if (!password) {
    const braceMatch = nzbUrl.match(/\{\{(.+?)\}\}/);
    if (braceMatch) {
      password = braceMatch[1];
      console.log(`  [NZB parser] NZB URL contains password pattern`);
    } else {
      try {
        const urlObj = new URL(nzbUrl);
        const urlPassword = urlObj.searchParams.get('password');
        if (urlPassword) {
          password = urlPassword;
          console.log(`  [NZB parser] NZB URL contains password parameter`);
        }
      } catch { /* ignore invalid URLs */ }
    }
  }

  const files: NzbFile[] = [];

  if (parsed.nzb?.file) {
    for (const file of parsed.nzb.file) {
      const subject = file.$.subject || '';
      const segments: Array<{ messageId: string; bytes: number; number: number }> = [];

      if (file.segments?.[0]?.segment) {
        for (const seg of file.segments[0].segment) {
          segments.push({
            messageId: seg._,
            bytes: parseInt(seg.$.bytes) || 0,
            number: parseInt(seg.$.number) || 0
          });
        }
      }

      files.push({ subject, segments });
    }
  }

  return { files, password };
}

/**
 * Container classification from a parsed NZB file list.
 *
 * Extracted from healthCheckPipeline so the pipeline and the t=get inspector
 * cannot drift apart. 'ISO' means the payload is a disc image with no playable
 * video container — these are routinely mislabeled as ordinary BluRay encodes,
 * so the payload is the only reliable signal.
 */
export function classifyNzbFiles(files: NzbFile[]): {
  containerType?: string;
  videoCount: number;
  archiveCount: number;
  discImageCount: number;
} {
  const videoFiles = files.filter(f => isVideoFile(f.subject));
  const archiveFiles = files.filter(f => isCompressedArchive(f.subject));
  const discImageFiles = files.filter(f => isDiscImageFile(f.subject));

  let containerType: string | undefined;
  if (videoFiles.length > 0) {
    containerType = getVideoContainerType(videoFiles[0].subject);
  } else if (discImageFiles.length > 0) {
    containerType = 'ISO';
  }

  return {
    containerType,
    videoCount: videoFiles.length,
    archiveCount: archiveFiles.length,
    discImageCount: discImageFiles.length,
  };
}
