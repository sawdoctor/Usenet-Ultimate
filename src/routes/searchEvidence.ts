/** Passive, per-manifest, bounded metadata only. No search or grab. */
import { createHash } from 'node:crypto';
import type { SearchTransportEvidence } from './searchTransportEvidence.js';

export interface SearchIdentity {
  type: 'movie' | 'series';
  imdbId?: string;
  tvdbId?: string;
  season?: number;
  episode?: number;
}
export interface PipelineCounts {
  observedAtMs: number;
  raw: number;
  preFiltered: number;
  clientFiltered: number;
  afterDeadCache: number;
  transport?: SearchTransportEvidence;
}

export function identityKey(id: SearchIdentity): string | undefined {
  const imdb = id.imdbId || '';
  const tvdb = id.tvdbId || '';
  if (imdb && !/^tt[0-9]{1,12}$/.test(imdb)) return;
  if (tvdb && !/^[0-9]{1,12}$/.test(tvdb)) return;
  if (id.type === 'movie' && imdb && !tvdb && id.season === undefined && id.episode === undefined) {
    return JSON.stringify(['movie',imdb]);
  }
  // Exact episode only. RSS, text, season packs and ambiguous requests excluded.
  if (id.type === 'series' && (imdb || tvdb)
      && Number.isSafeInteger(id.season) && id.season! >= 0
      && Number.isSafeInteger(id.episode) && id.episode! >= 1) {
    return JSON.stringify(['series',imdb,tvdb,id.season,id.episode]);
  }
}

export class SearchEvidenceStore {
  private rows = new Map<string, PipelineCounts & {
    returned: number; possiblyCapped: boolean;
  }>();
  constructor(private maxRows=200,private ttlMs=10*60*1000) {}
  private key(manifest: string,id: SearchIdentity) {
    const identity=identityKey(id);
    return manifest && identity ? createHash('sha256').update(manifest).update('\0').update(identity).digest('hex') : undefined;
  }
  remember(manifest: string,id: SearchIdentity,counts: PipelineCounts,returned: number,cap: number,now=Date.now()) {
    // Mixed live and reused raw results cannot be labelled a fresh availability observation.
    // Keep an earlier valid observation at its original timestamp, if there is one.
    if (counts.transport?.rawReuse) return;
    const key=this.key(manifest,id);
    if (!key || counts.observedAtMs>now || now-counts.observedAtMs>=this.ttlMs) return;
    const prior=this.rows.get(key);
    if (prior && prior.observedAtMs>counts.observedAtMs) return;
    this.rows.delete(key);
    this.rows.set(key,{...counts,returned,possiblyCapped:returned>=cap});
    while (this.rows.size>this.maxRows) {
      const first=this.rows.keys().next();
      if (first.done) break;
      this.rows.delete(first.value);
    }
  }
  inspect(manifest: string,id: SearchIdentity,now=Date.now()) {
    const key=this.key(manifest,id);
    const row=key ? this.rows.get(key) : undefined;
    if (!row || now<row.observedAtMs || now-row.observedAtMs>=this.ttlMs) {
      return {schema:1,status:'not-observed',coverage:'unknown',rarity:'unknown'};
    }
    return {schema:1,status:'observed',identity:id,...row,
      coverage:'unknown',rarity:'unknown',eligibleAlternatives:null,
      healthMode:'selected-grab-not-verified',
      reason:'Pipeline counts do not establish complete upstream coverage, Arr acceptance or playable alternatives'};
  }
}
