// Generates docs/requirements/specification.md from requirements.json (workbook text), docs/api/openapi.json
// (contract) and traceability.md. Run from the repo root:
//   node docs/requirements/generate-specification.mjs docs/requirements/requirements.json docs/api/openapi.json docs/requirements/traceability.md docs/requirements/specification.md
// Generates docs/requirements/specification.md from requirements.json, openapi.json and traceability.md.
// usage: node gen-spec.mjs <requirements.json> <openapi.json> <traceability.md> <out.md>
import { readFileSync, writeFileSync } from 'node:fs';

const [reqPath, apiPath, trPath, outPath] = process.argv.slice(2);
if (!reqPath || !apiPath || !trPath || !outPath) {
  console.error('usage: gen-spec.mjs <requirements.json> <openapi.json> <traceability.md> <out.md>');
  process.exit(1);
}

const reqs = JSON.parse(readFileSync(reqPath, 'utf8')).requirements;
const api = JSON.parse(readFileSync(apiPath, 'utf8'));
const trText = readFileSync(trPath, 'utf8');
const ids = new Set(reqs.map((r) => r.id));

const HTTP = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const METHOD_RE = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[^\s;,)`]*)/g;
const PAGE_RE = /^(page|pageSize|page_size|perPage|per_page|limit|offset|cursor|take|skip|size)$/i;
const SORT_RE = /^(sort|sortBy|sort_by|order|orderBy|order_by|direction|sortOrder)$/i;

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const idRe = (id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`);
const citedIds = (text) =>
  [...text.matchAll(/\b[A-Z]{2,5}-\d+(?:-[A-Za-z]|[a-z])?\b/g)].map((m) => m[0]).filter((id) => ids.has(id));

// Operations, in openapi order.
const ops = [];
for (const [path, item] of Object.entries(api.paths ?? {})) {
  for (const key of Object.keys(item)) {
    if (!HTTP.includes(key)) continue;
    ops.push({ method: key.toUpperCase(), path, op: item[key] });
  }
}
const findOp = (method, path) => ops.find((o) => o.method === method && o.path === path);

// Traceability rows: ID -> endpoint cell.
const trRows = new Map();
for (const line of trText.split(/\r?\n/)) {
  if (!line.startsWith('|')) continue;
  // Cells are split on unescaped pipes; `\|` inside a cell is an alternation written as "a\|b".
  const cells = line
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map((s) => s.trim().replace(/\\\|/g, '|'));
  if (cells.length < 3 || !ids.has(cells[0])) continue;
  if (trRows.has(cells[0])) console.error(`warning: duplicate traceability row ${cells[0]}`);
  trRows.set(cells[0], { endpointsCell: cells[2] });
}
const missingRows = reqs.filter((r) => !trRows.has(r.id)).map((r) => r.id);
if (missingRows.length) console.error(`warning: no traceability row for ${missingRows.join(', ')}`);

// "PATCH /x/:id/suspend|reactivate" expands to two endpoints; a query string is dropped.
const expandPath = (raw) => {
  const path = raw.replace(/\?.*$/, '').replace(/:([A-Za-z_]\w*)/g, '{$1}');
  const alt = path.match(/^(.*\/)([^/|]+(?:\|[^/|]+)+)$/);
  return alt ? alt[2].split('|').map((last) => alt[1] + last) : [path];
};
const traceEndpoints = (cell) =>
  [...cell.matchAll(METHOD_RE)].flatMap((m) => expandPath(m[2]).map((path) => ({ method: m[1], path })));

const resolve = (obj, section) => {
  if (obj && obj.$ref) {
    const name = obj.$ref.split('/').pop();
    return api.components?.[section]?.[name] ?? obj;
  }
  return obj;
};

const schemaName = (s) => {
  if (!s) return null;
  if (s.$ref) return s.$ref.split('/').pop();
  if (s.allOf?.length) return schemaName(s.allOf[0]);
  if (s.type === 'array') {
    const n = schemaName(s.items);
    return n ? `${n}[]` : 'array';
  }
  return s.type ?? 'inline';
};

const mediaOf = (content) => {
  if (!content) return null;
  const type = content['application/json'] ? 'application/json' : Object.keys(content)[0];
  return type ? { type, media: content[type] } : null;
};

const requestBodyLabel = (op) => {
  const body = resolve(op.requestBody, 'requestBodies');
  if (!body) return '—';
  const m = mediaOf(body.content);
  if (!m) return '—';
  const name = schemaName(m.media.schema) ?? 'no schema';
  return m.type === 'application/json' ? `\`${name}\`` : `\`${name}\` (${m.type})`;
};

const successLabel = (op) => {
  const code = Object.keys(op.responses ?? {})
    .filter((c) => /^2\d\d$/.test(c))
    .sort()[0];
  if (!code) return '—';
  const m = mediaOf(resolve(op.responses[code], 'responses').content);
  if (!m) return `\`${code}\` (no content)`;
  const name = schemaName(m.media.schema);
  return name ? `\`${code}\` \`${name}\`` : `\`${code}\``;
};

const queryLabel = (op) => {
  const params = (op.parameters ?? [])
    .map((p) => resolve(p, 'parameters'))
    .filter((p) => p && p.in === 'query')
    .map((p) => {
      const kind = PAGE_RE.test(p.name) ? 'pagination' : SORT_RE.test(p.name) ? 'sort' : 'filter';
      return `\`${p.name}\` (${kind})`;
    });
  return params.length ? params.join(', ') : '—';
};

const errorLines = (op) =>
  Object.entries(op.responses ?? {})
    .filter(([code]) => !/^2\d\d$/.test(code))
    .map(([code, r]) => {
      const desc = oneLine(resolve(r, 'responses')?.description);
      return `  - \`${code}\` — ${desc || '—'}`;
    });

const endpointBlock = (e) => {
  const lines = [];
  if (!e.op) {
    lines.push(`- **\`${e.method} ${e.path}\`** — not in openapi.json (traceability only)`);
    return lines.join('\n');
  }
  const summary = oneLine(e.op.summary);
  lines.push(`- **\`${e.method} ${e.path}\`**${summary ? ` — ${summary}` : ''}`);
  lines.push(`  - Request body: ${requestBodyLabel(e.op)}`);
  lines.push(`  - Success response: ${successLabel(e.op)}`);
  lines.push(`  - Query params: ${queryLabel(e.op)}`);
  const errs = errorLines(e.op);
  lines.push(errs.length ? '  - Errors:' : '  - Errors: —');
  lines.push(...errs.map((l) => `  ${l}`));
  const rules = e.op.description ? e.op.description : '_No rules documented._';
  lines.push('');
  lines.push('<details><summary>Rules</summary>');
  lines.push('');
  lines.push(rules);
  lines.push('');
  lines.push('</details>');
  return lines.join('\n');
};

// Endpoints for one requirement: openapi operations citing the ID, then traceability-only endpoints.
const endpointsFor = (req) => {
  const found = new Map();
  const add = (method, path, op) => {
    const key = `${method} ${path}`;
    if (!found.has(key)) found.set(key, { method, path, op });
  };
  const re = idRe(req.id);
  for (const o of ops) {
    if (re.test(`${o.op.summary ?? ''}\n${o.op.description ?? ''}`)) add(o.method, o.path, o.op);
  }
  const tr = trRows.get(req.id);
  if (tr) {
    for (const e of traceEndpoints(tr.endpointsCell)) add(e.method, e.path, findOp(e.method, e.path)?.op ?? null);
  }
  return [...found.values()];
};

const requirementBlock = (req) => {
  const out = [];
  out.push(`### ${req.id} — ${req.type.charAt(0).toUpperCase()}${req.type.slice(1)}`);
  out.push('');
  out.push(
    req.requirement
      .split(/\r?\n/)
      .map((l) => (l.trim() ? `> ${l}` : '>'))
      .join('\n'),
  );
  out.push('');
  const deps = Array.isArray(req.dependsOn) ? req.dependsOn.join(', ') : req.dependsOn;
  out.push(`**Actors:** ${req.actors || '—'}`);
  out.push('');
  out.push(`**Depends on:** ${deps || '—'}`);
  out.push('');
  const endpoints = endpointsFor(req);
  if (endpoints.length === 0) {
    const cell = trRows.get(req.id)?.endpointsCell;
    out.push(`**Implementation:** ${cell || '—'}`);
  } else {
    out.push('**Endpoints**');
    out.push('');
    out.push(endpoints.map(endpointBlock).join('\n'));
  }
  out.push('');
  return { text: out.join('\n'), endpoints: endpoints.length };
};

// Modules in order of first appearance in the workbook.
const modules = [...new Set(reqs.map((r) => r.module))];
const sections = [];
let zeroEndpointIds = [];
for (const mod of modules) {
  sections.push(`## ${mod}`, '');
  for (const req of reqs.filter((r) => r.module === mod)) {
    const { text, endpoints } = requirementBlock(req);
    if (endpoints === 0) zeroEndpointIds.push(req.id);
    sections.push(text);
  }
}

// Operations that cite no workbook ID.
const uncited = ops.filter((o) => citedIds(`${o.op.summary ?? ''}\n${o.op.description ?? ''}`).length === 0);
const uncitedLines = uncited.length
  ? uncited.map((o) => `- \`${o.method} ${o.path}\`${o.op.summary ? ` — ${oneLine(o.op.summary)}` : ''}`).join('\n')
  : '_None._';

const DISCREPANCIES = `## Discrepancies & gaps

| # | Area | Finding | Resolution |
|---|---|---|---|
| D1 | PAY-04, evaluation | \`docs/deployment/README.md\` set \`PLATFORM_CURRENCY=USD\`; the final evaluation requires EGP (\`docs/evaluation/seed.md\`). | Deployment guide and live environment set to EGP. |
| D2 | PAY-03 | The deployment guide subscribed the Stripe webhook only to \`payment_intent.*\`; refund status needs \`refund.created\`, \`refund.updated\`, \`refund.failed\` (as the README's \`stripe listen\` line has). | Deployment guide corrected; the Stripe dashboard endpoint must list the refund events. |
| D3 | Seed list | The Seed List names Luxor (city) and LXR (airport), absent from the 8-row reference datasets. | Handled in \`backend/scripts/eval-seed.ts\` (documented at the top of the file). |
| D4 | Brief vs workbook | The brief cites ACC-03 and BLG-11 (not in the workbook); maps \`PUT /api/hotels/:id/policies\` to HTL-08 (it serves HTL-09/HTL-10) and \`GET /api/itineraries/:id/hotels\` to ITN-09 (it serves ITN-25). \`POST /api/flight-bookings\` is an alias of \`/quote\`; the hold plus the verified payment webhook replace a separate create call. | Traced to the workbook IDs in traceability.md. |
| D5 | HTL-21, ACC-12, ITN-03 | Cancel button shown on the check-in day though the API refuses it; the deactivation 409 message said "confirmed" when a pending hold blocks it; budget and transport edits did not update the itinerary's \`updatedAt\`. | Fixed with tests. |
| D6 | ITN-18, GEN-05 | Public itinerary pages show per-currency city subtotals (cached, shared across viewers; TRVL-205); itinerary days (max 60) are returned unpaginated. | Documented; not changed. |
`;

const intro = [
  '# Requirement-to-API specification',
  '',
  'Generated by a script from three inputs, so do not edit it by hand:',
  '',
  '- `requirements.json`: the workbook requirement text, verbatim (the requirement blockquotes, actors and dependencies).',
  '- `openapi.json`: the API contract (operations, request and response schemas, error responses, and the rules in each operation description).',
  '- `traceability.md`: the endpoint cell that is used when no operation cites a requirement ID (frontend and job requirements).',
  '',
  'Regenerate it with `node docs/requirements/generate-specification.mjs` (usage at the top of that file) after an API change so the endpoint, schema and rule details stay in step with the contract.',
  '',
].join('\n');

const body = [
  intro,
  sections.join('\n'),
  '## Endpoints without a requirement ID',
  '',
  'Operations whose summary and description cite no workbook ID.',
  '',
  uncitedLines,
  '',
  DISCREPANCIES,
].join('\n');

writeFileSync(outPath, body.replace(/\n*$/, "\n"), 'utf8');

const headingCount = (body.match(/^### /gm) ?? []).length;
console.error(
  `requirements: ${reqs.length}, headings: ${headingCount}, zero-endpoint IDs: ${zeroEndpointIds.length} [${zeroEndpointIds.join(', ')}], operations without ID: ${uncited.length}`,
);
