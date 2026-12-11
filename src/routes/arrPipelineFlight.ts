/** Coalescing for deployment-global Arr search snapshots, not signed responses. */
import { createHash } from 'node:crypto';
import { SearchSingleFlight } from '../parsers/searchSingleFlight.js';
import type { PipelineCounts } from './searchEvidence.js';

export type SearchSnapshot = { at: number; results: any[]; evidence: PipelineCounts };
export function arrPipelineKey(identity: unknown[], configuration: unknown): string {
  return createHash('sha256').update(JSON.stringify(['arr-pipeline-v1',identity,configuration])).digest('hex');
}
function annotateReuse(value: SearchSnapshot, kind: 'cache' | 'coalesced'): SearchSnapshot {
  const observed = Math.min(value.at, value.evidence.transport?.rawReuse?.oldestObservedAtMs ?? value.at);
  value.evidence.transport = {
    aggregate:{empty:0,nonempty:0,failed:0}, perIndexer:{empty:0,nonempty:0,failed:0},
    paginationUncertain:0, orchestrationFailures:0,
    rawReuse:{cache:kind === 'cache' ? 1 : 0,coalesced:kind === 'coalesced' ? 1 : 0,oldestObservedAtMs:observed},
  };
  return value;
}
export function reusedPipeline(hit: SearchSnapshot): SearchSnapshot {
  return annotateReuse(structuredClone(hit),'cache');
}
export class ArrPipelineFlights {
  private readonly flights = new SearchSingleFlight<SearchSnapshot>();
  async run(key: string, execute: () => Promise<SearchSnapshot>): Promise<SearchSnapshot> {
    const delivery = await this.flights.run(key,execute);
    return delivery.delivery === 'coalesced' ? annotateReuse(delivery.value,'coalesced') : delivery.value;
  }
}
