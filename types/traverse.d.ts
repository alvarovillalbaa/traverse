import type { SessionOptions, SessionEvidence, Session } from './index.js';
import type { ApiOptions, Api } from './api.js';

type Result<T> = T | PromiseLike<T>;
export type Layer = 'unit' | 'integration' | 'api' | 'ui';
interface Timing {
  readonly name: string;
  readonly status: 'passed' | 'failed' | 'cancelled';
  readonly code: string | null;
  readonly durationMs: number;
}
export interface TraceStep extends Timing {
  readonly sequence: number;
  readonly layer: Layer;
  /** Field path from an authored contract. No expected or observed values. */
  readonly path?: string;
  readonly session?: SessionEvidence;
}
/** The outcome of this callback and its owned resources, independent of the host verdict. */
export interface Trace extends Timing {
  readonly schemaVersion: 1;
  readonly steps: readonly TraceStep[];
}
export interface TraverseOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  stepTimeoutMs?: number;
  api?: Omit<ApiOptions, 'signal'>;
  ui?: Omit<SessionOptions, 'signal'>;
  onTrace?: (trace: Trace) => void | Promise<void>;
}
export interface Steps {
  readonly signal: AbortSignal;
  unit<T>(name: string, work: (signal: AbortSignal) => Result<T>): Promise<Awaited<T>>;
  integration<T>(name: string, work: (signal: AbortSignal) => Result<T>): Promise<Awaited<T>>;
  api<T>(name: string, work: (request: Api, signal: AbortSignal) => Result<T>): Promise<Awaited<T>>;
  ui<T>(name: string, work: (ui: Session, signal: AbortSignal) => Result<T>): Promise<Awaited<T>>;
}
/** Use static, non-sensitive names. They appear in exported reports. */
export function traverse(name: string, body: (steps: Steps) => Result<void>, options?: TraverseOptions): Promise<Trace>;
