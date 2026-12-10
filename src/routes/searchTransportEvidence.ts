/** Request-local, bounded diagnostic counters. Never holds URLs, titles, or credentials. */
import { AsyncLocalStorage } from 'node:async_hooks';

export type Transport = 'aggregate' | 'perIndexer';
export type Outcome = 'empty' | 'nonempty' | 'failed';
type Counts = Record<Outcome,number>;
export interface SearchTransportEvidence {
  aggregate: Counts;
  perIndexer: Counts;
  paginationUncertain: number;
  orchestrationFailures: number;
}
const context = new AsyncLocalStorage<SearchTransportEvidence>();
const empty = (): Counts => ({empty:0,nonempty:0,failed:0});

export async function observeTransport<T>(work:()=>Promise<T>):Promise<{result:T,transport:SearchTransportEvidence}> {
  const transport:SearchTransportEvidence = {aggregate:empty(),perIndexer:empty(),paginationUncertain:0,orchestrationFailures:0};
  const result=await context.run(transport,work);
  return {result,transport};
}
export function recordTransport(kind:Transport,outcome:Outcome):void {
  const row=context.getStore();
  if (row) row[kind][outcome]++;
}
export function recordPaginationUncertain():void {
  const row=context.getStore();
  if (row) row.paginationUncertain++;
}
export function recordOrchestrationFailure():void {
  const row=context.getStore();
  if (row) row.orchestrationFailures++;
}
