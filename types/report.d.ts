import type { Trace } from './traverse.js';

/** Returns a standalone offline HTML document for 1–500 traces, up to 10,000 steps including UI operations. */
export function renderReport(evidence: Trace | readonly Trace[]): string;
/** Returns plain text for one trace. Neither formatter writes to a file or terminal. */
export function formatTrace(evidence: Trace): string;
