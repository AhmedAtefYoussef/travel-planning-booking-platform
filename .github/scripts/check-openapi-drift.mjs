// Fails when the committed API contract (docs/api/openapi.json) no longer matches the code.
// The frontend generates its typed client from that file, so drift breaks the backend/frontend contract.
// Usage: node .github/scripts/check-openapi-drift.mjs <generated.json> <committed.json>
// Fix: in backend/, run `npm run openapi:export` and commit docs/api/openapi.json.
import { appendFileSync, readFileSync } from 'node:fs';
import { openApiDrift } from './ci-checks.mjs';

const [generatedFile, committedFile] = process.argv.slice(2);
if (!generatedFile || !committedFile) {
  console.error(
    'Usage: check-openapi-drift.mjs <generated.json> <committed.json>',
  );
  process.exit(2);
}
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const drift = openApiDrift(read(generatedFile), read(committedFile));

const list = (title, items) =>
  items.length
    ? [`**${title}** (${items.length})`, ...items.map((i) => `- \`${i}\``)]
    : [];
const out = drift.inSync
  ? '### Committed OpenAPI contract: in sync with the code'
  : [
      '### Committed OpenAPI contract: out of date',
      'In `backend/`, run `npm run openapi:export` and commit `docs/api/openapi.json` (the frontend types are generated from it).',
      ...list('Operations added in code', drift.added),
      ...list('Operations removed from code', drift.removed),
      ...list('Operations changed', drift.changed),
      ...list('Path-level fields changed', drift.pathLevel),
      ...list('Other sections changed', drift.sections),
    ].join('\n');

console.log(out);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + '\n');
if (!drift.inSync) {
  console.log(
    '::error file=docs/api/openapi.json::The committed OpenAPI contract does not match the code; run npm run openapi:export in backend/ and commit it.',
  );
  process.exit(1);
}
