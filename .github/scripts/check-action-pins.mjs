// Every remote action in .github/workflows must be pinned to a full commit SHA (supply-chain hardening);
// keep the version as a trailing comment, e.g. `uses: actions/checkout@<sha> # v7.0.1`.
// Dependabot (github-actions ecosystem) bumps the SHA and the comment together.
// Run from the repo root: node .github/scripts/check-action-pins.mjs
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unpinnedActions } from './ci-checks.mjs';

const DIR = '.github/workflows';
const problems = readdirSync(DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) =>
    unpinnedActions(readFileSync(join(DIR, f), 'utf8')).map((p) => ({
      file: join(DIR, f).replaceAll('\\', '/'),
      ...p,
    })),
  );

const out = [
  `### Action pinning: ${problems.length ? `${problems.length} unpinned` : 'OK'}`,
  ...problems.map((p) => `- :x: \`${p.file}:${p.line}\` \`${p.ref}\``),
].join('\n');
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, out + '\n');
for (const p of problems)
  console.log(
    `::error file=${p.file},line=${p.line}::${p.ref} is not pinned to a full commit SHA`,
  );
process.exit(problems.length ? 1 : 0);
