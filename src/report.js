import { ERROR_CODES, TraverseError, label } from './protocol.js';

const layers = ['unit', 'integration', 'api', 'ui'];
const operations = ['open', 'click', 'fill', 'press', 'check', 'agent_act', 'agent_assert', 'close'];
const states = ['passed', 'failed', 'cancelled'];

// Reports may come from JSON or another process. Copy only fields used for display.
const field = (item, key) => Object.getOwnPropertyDescriptor(item, key)?.value;
function requireValid(condition) {
  if (!condition) throw new TraverseError('invalid_options');
}

function outcome(item) {
  const status = field(item, 'status'), code = field(item, 'code'), durationMs = field(item, 'durationMs');
  requireValid(states.includes(status) && (status === 'passed' ? code === null : ERROR_CODES.includes(code)));
  requireValid(Number.isSafeInteger(durationMs) && durationMs >= 0);
  return { status, code, durationMs };
}

function project(input) {
  let remaining = 10_000;
  function steps(items, ui = false) {
    const length = field(items, 'length');
    requireValid(Array.isArray(items) && Number.isSafeInteger(length) && length >= 0 && length <= remaining);
    remaining -= length;
    return Array.from({ length }, (_, index) => {
      const step = field(items, index), sequence = field(step, 'sequence');
      requireValid(sequence === index + 1);
      if (ui) {
        const type = field(step, 'type');
        requireValid(operations.includes(type));
        return { sequence, type, ...outcome(step) };
      }
      const layer = field(step, 'layer'), session = field(step, 'session');
      requireValid(layers.includes(layer));
      const path = field(step, 'path');
      const result = { sequence, layer, name: label(field(step, 'name')), ...outcome(step), path, session: undefined };
      if (path !== undefined) {
        requireValid(result.code === 'assertion_failed' && typeof path === 'string' && path.length <= 1_600
          && /^\$(?:\.[a-zA-Z_$][a-zA-Z0-9_$]{0,47}|\[(?:field#)?\d{1,5}\]){0,32}$/.test(path));
      }
      if (session !== undefined) {
        requireValid(layer === 'ui' && field(session, 'schemaVersion') === 1);
        const lifecycle = field(session, 'lifecycle');
        requireValid(['open', 'closing', 'closed', 'cancelled', 'timed_out', 'failed'].includes(lifecycle));
        result.session = { lifecycle, steps: steps(field(session, 'steps'), true) };
      }
      return result;
    });
  }
  try {
    const list = Array.isArray(input) ? input : [input], length = field(list, 'length');
    requireValid(Number.isSafeInteger(length) && length >= 1 && length <= 500);
    return Array.from({ length }, (_, index) => {
      const item = field(list, index);
      requireValid(field(item, 'schemaVersion') === 1);
      return { name: label(field(item, 'name')), ...outcome(item), steps: steps(field(item, 'steps')) };
    });
  } catch {
    throw new TraverseError('invalid_options');
  }
}

const duration = item => `${item.durationMs} ms`;
const problem = item => item.status !== 'passed';

export function formatTrace(evidence) {
  const [trace] = project([evidence]);
  function line(item, title) {
    return `${item.status.toUpperCase().padEnd(9)}  ${title}  ${duration(item)}${item.code ? '  ' + item.code : ''}`;
  }
  const lines = [line(trace, trace.name)];
  for (const step of trace.steps) {
    lines.push(`  ${line(step, `${step.sequence}. [${step.layer}] ${step.name}`)}${step.path ? ' at ' + step.path : ''}`);
    if (step.session) {
      lines.push(`    Session ${step.session.lifecycle}`);
      for (const call of step.session.steps) lines.push(`    ${line(call, call.type)}`);
    }
  }
  return lines.join('\n');
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function reason(item) {
  const path = field(item, 'path');
  return item.code ? `<code>${item.code}${path ? ' at ' + escape(path) : ''}</code>` : '';
}
const status = item => `<span class="badge ${item.status}">${item.status}</span>`;
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
function sum(items) {
  const total = items.reduce((result, item) => result + item.durationMs, 0);
  requireValid(Number.isSafeInteger(total));
  return total;
}

function sessionDetails(session) {
  if (!session) return '';
  return `<details class="session"${session.steps.some(problem) ? ' open' : ''}>
    <summary>Session ${session.lifecycle} · ${plural(session.steps.length, 'operation')}</summary>
    <ol>${session.steps.map(call => `<li>${call.type} ${status(call)} ${reason(call)} · ${duration(call)}</li>`).join('')}</ol>
  </details>`;
}

function traceDetails(trace, index, expand) {
  const id = `trace-${index + 1}`;
  return `<details class="trace" id="${id}"${expand ? ' open' : ''}>
    <summary><b>${escape(trace.name)}</b>${reason(trace)}${status(trace)}<span class="time">${duration(trace)}</span></summary>
    <ol>${trace.steps.map(step => `<li id="${id}-${step.sequence}">
      <div class="step"><small>${step.sequence} · ${step.layer}</small><span>${escape(step.name)}</span>
      ${reason(step)}${status(step)}<span class="time">${duration(step)}</span></div>${sessionDetails(step.session)}
    </li>`).join('')}</ol>
  </details>`;
}

function highlight(traces) {
  let index = traces.findIndex(trace => trace.status === 'failed');
  if (index < 0) index = traces.findIndex(problem);
  if (index < 0) return '';
  const trace = traces[index], step = trace.steps.find(problem);
  const target = `trace-${index + 1}${step ? '-' + step.sequence : ''}`;
  return `<a class="focus ${trace.status}" href="#${target}">
    <small>First ${trace.status === 'failed' ? 'failure' : 'cancellation'} ↓</small>
    <b>${escape(trace.name)}</b> ${step ? `/ ${step.layer} / ${escape(step.name)}` : ''}
    ${reason(step ?? trace)}</a>`;
}

function matrixCell(items, layer) {
  const heading = `<small aria-hidden="true">${layer}</small>`;
  if (!items) return `<td>${heading}—</td>`;
  const target = items.find(item => item.status === 'failed') ?? items.find(problem) ?? items[0];
  const counts = states.map(state => {
    const count = items.filter(item => item.status === state).length;
    return count ? `<span>${count} ${state}</span>` : '';
  });
  return `<td>${heading}<a class="${target.status}" href="#${target.id}">${counts.join('')}</a></td>`;
}

function behaviorMatrix(traces) {
  const rows = new Map();
  traces.forEach((trace, index) => {
    if (!rows.has(trace.name)) rows.set(trace.name, Object.create(null));
    const row = rows.get(trace.name);
    for (const step of trace.steps) {
      (row[step.layer] ??= []).push({ status: step.status, id: `trace-${index + 1}-${step.sequence}` });
    }
  });
  return `<h2 id="matrix">Behavior by layer</h2>
    <table aria-labelledby="matrix">
      <caption>Step counts by trace name. A dash means no steps were observed.</caption>
      <thead><tr><th scope="col">Behavior</th>${layers.map(layer => `<th scope="col">${layer}</th>`).join('')}</tr></thead>
      <tbody>${Array.from(rows, ([name, row]) => `<tr><th scope="row">${escape(name)}</th>
        ${layers.map(layer => matrixCell(row[layer], layer)).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

export function renderReport(evidence) {
  const traces = project(evidence), steps = traces.flatMap(trace => trace.steps);
  const counts = states.map(state => `<span class="${state}">${traces.filter(trace => trace.status === state).length} ${state}</span>`);
  const groups = layers.map(layer => {
    const matches = steps.filter(step => step.layer === layer);
    if (!matches.length) return '';
    return `<div><small>${layer}</small><strong>${sum(matches)} ms</strong>
      ${matches.length - matches.filter(problem).length} of ${plural(matches.length, 'step')} passed</div>`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Traverse · Trace report</title><style>${styles}</style></head>
<body><main><header><small>Traverse / trace report</small>
<h1>${plural(traces.length, 'trace')} <span>· ${sum(traces)} ms cumulative</span></h1>
<div class="counts">${counts.join('')}</div></header>
${highlight(traces)}
${steps.length ? `<section aria-label="Time by layer">${groups.join('')}</section>` : ''}
${traces.length > 1 ? behaviorMatrix(traces) : ''}
<h2>Step details</h2>
${traces.map((trace, index) => traceDetails(trace, index, traces.length === 1 || problem(trace))).join('')}
<footer>Trace status describes Traverse operations. Your test runner owns the final verdict.</footer>
</main></body></html>`;
}

const styles = `
*{box-sizing:border-box}
body{margin:0;background:#f5f6f7;color:#182632;font:16px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{max-width:65rem;margin:auto;padding:3rem 1rem}
header,.trace,section,.focus{background:white;border:1px solid #d5dce1;border-radius:12px}
header{background:#142c39;color:white;padding:2rem}
header small{color:#92efcd}
h1{font-size:2.4rem;letter-spacing:-.04em;margin:.4rem 0 1rem}
h1 span{display:inline-block;font-size:1rem;font-weight:400;letter-spacing:0;color:#ccdae4}
h2{font-size:1.15rem;margin:2rem 0 .75rem}
small,.badge,code{font:600 .78rem/1.5 ui-monospace,monospace}
small{text-transform:uppercase;letter-spacing:.07em;color:#435768}
.counts,section,.step,.trace>summary{display:flex;align-items:center;flex-wrap:wrap;gap:.65rem}
.counts span,.badge{padding:.25rem .7rem;border-radius:6px;font-weight:600}
.passed{color:#07573b;background:#d9f6e8}
.failed{color:#98222a;background:#ffe5e5}
.cancelled{color:#784100;background:#ffedc5}
.focus,section{padding:1rem 1.4rem;margin-top:1rem}
.focus{display:block;text-decoration:none;border:1px solid currentColor}
.focus small{display:block;color:inherit;text-decoration:underline;margin-bottom:.3rem}
code{border:1px solid #bcc6cd;padding:.2rem .4rem;border-radius:4px}
section{gap:1rem;color:#435768;font-size:.85rem}
section div{flex:1 1 11rem;border-left:3px solid #178670;padding-left:.8rem}
strong{display:block;font-size:1.3rem;color:#182632}
table{width:100%;border-spacing:0;border:1px solid #d5dce1;border-radius:12px;background:white;font-size:.88rem;text-align:center;table-layout:fixed}
caption{text-align:left;color:#435768;padding-bottom:.8rem}
th,td{padding:.65rem}
th:first-child{text-align:left;width:30%;padding-left:1rem}
thead{text-transform:uppercase;letter-spacing:.06em;font-size:.75rem;color:#435768}
tbody td,tbody th{border-top:1px solid #e3e7ea}
td small{display:none}
td a{display:block;border-radius:6px;padding:.4rem;font-weight:600;text-decoration-thickness:1px;text-underline-offset:.2em}
td span{display:block}
.trace{margin-bottom:.65rem}
summary{cursor:pointer}
.trace>summary,.step{padding:1rem 1.4rem}
.trace>summary::before{content:'›';font-size:1.4rem;line-height:1;color:#435768}
.trace[open]>summary::before{transform:rotate(90deg)}
.trace b,.step>span:first-of-type{flex:1 1 12rem}
.time{min-width:5rem;text-align:right;font-size:.9rem;color:#435768}
ol{padding:0;margin:0;list-style:none}
.trace>ol>li{border-top:1px solid #e3e7ea}
.step small{width:9rem}
.session{margin:0 1.4rem 1rem;padding:.65rem 1rem;background:#f5f6f7;font-size:.9rem}
.session li{padding:.4rem 0}
footer{margin-top:2rem;color:#435768;font-size:.9rem}
:target,:focus-visible{outline:3px solid #2160c4;outline-offset:3px;scroll-margin:1rem}
@media(max-width:46rem){
  main{padding:1rem .75rem}
  header,.trace>summary,.step{padding:1rem}
  .trace b{flex-basis:80%}
  .step small,.step>span:first-of-type{flex-basis:100%}
  .time{margin-left:auto}
  table,caption,tbody{display:block}
  caption{padding:.75rem}
  thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:.4rem}
  tbody tr+tr{border-top:1px solid #d5dce1}
  tbody td,tbody th{border:none;padding:.35rem}
  tbody th:first-child{width:auto;grid-column:1/-1;padding-left:.35rem}
  td small{display:block;margin-bottom:.3rem}
}`;
