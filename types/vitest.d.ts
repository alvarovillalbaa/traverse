import type { Api, Driver, Session, SessionEvidence, SessionOptions, TraverseOptions } from './index.js';

export interface BehaviorChecks {
  unit?: (signal: AbortSignal) => unknown;
  integration?: (signal: AbortSignal) => unknown;
  api?: (request: Api, signal: AbortSignal) => unknown;
  ui?: (ui: Session, signal: AbortSignal) => unknown;
}
/** Registers one test per supplied layer using the consumer's test function. */
export function defineBehavior(
  test: (name: string, body: (context: { signal: AbortSignal }) => Promise<void>) => unknown,
  name: string,
  checks: BehaviorChecks,
  options?: Omit<TraverseOptions, 'signal'>,
): void;

export interface TaskLike {
  readonly id?: string;
  readonly result?: { readonly state?: string };
}
export interface FixtureContext { readonly task: TaskLike; readonly signal: AbortSignal }
export interface UiFixtureOptions extends Omit<SessionOptions, 'createDriver'> {
  createDriver(input: FixtureContext): Driver | Promise<Driver>;
  onEvidence?: (
    evidence: SessionEvidence,
    /** Runner state observed during teardown; not its final post-cleanup verdict. */
    context: { readonly taskId: string | null; readonly testState: string | null },
  ) => void | Promise<void>;
}
export type UiFixture = (context: FixtureContext, use: (session: Session) => Promise<void>) => Promise<void>;
export function createUiFixture(options: UiFixtureOptions): UiFixture;
