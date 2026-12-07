import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, openApiDrift, unpinnedActions } from './ci-checks.mjs';

const spec = (paths, extra = {}) => ({
  openapi: '3.0.0',
  info: { title: 'API', version: '1' },
  paths,
  ...extra,
});

test('canonicalJson ignores key order but not array order', () => {
  assert.equal(
    canonicalJson({ b: 1, a: { d: 2, c: 3 } }),
    canonicalJson({ a: { c: 3, d: 2 }, b: 1 }),
  );
  assert.notEqual(canonicalJson([1, 2]), canonicalJson([2, 1]));
});

test('openApiDrift is in sync when only key order differs', () => {
  const a = spec({ '/x': { get: { summary: 'S', tags: ['t'] } } });
  const b = spec({ '/x': { get: { tags: ['t'], summary: 'S' } } });
  assert.equal(openApiDrift(a, b).inSync, true);
});

test('openApiDrift names added, removed and changed operations', () => {
  const committed = spec({
    '/a': { get: { summary: 'A' } },
    '/b': { post: { summary: 'B' } },
  });
  const generated = spec({
    '/a': { get: { summary: 'A changed' } },
    '/c': { delete: { summary: 'C' } },
  });
  const d = openApiDrift(generated, committed);
  assert.equal(d.inSync, false);
  assert.deepEqual(d.added, ['DELETE /c']);
  assert.deepEqual(d.removed, ['POST /b']);
  assert.deepEqual(d.changed, ['GET /a']);
});

test('openApiDrift reports schema and path-level parameter changes', () => {
  const committed = spec(
    { '/a': { parameters: [{ name: 'id' }], get: {} } },
    { components: { schemas: { X: { type: 'string' } } } },
  );
  const generated = spec(
    { '/a': { parameters: [{ name: 'key' }], get: {} } },
    { components: { schemas: { X: { type: 'number' } } } },
  );
  const d = openApiDrift(generated, committed);
  assert.deepEqual(d.sections, ['components']);
  assert.deepEqual(d.pathLevel, ['/a']);
});

test('unpinnedActions accepts full SHAs and flags tags, branches and short SHAs', () => {
  const sha = 'a'.repeat(40);
  const yaml = [
    'steps:',
    `  - uses: actions/checkout@${sha} # v7.0.1`,
    '  - uses: actions/setup-node@v7',
    `      uses: "github/codeql-action/init@${sha}"`,
    '  - uses: some/action@main',
    '  - uses: other/action@abc1234',
    '  - uses: ./.github/actions/local',
    '  - uses: docker://alpine:3',
    '    run: echo "uses: not/a-step@v1"',
  ].join('\n');
  assert.deepEqual(unpinnedActions(yaml), [
    { line: 3, ref: 'actions/setup-node@v7' },
    { line: 5, ref: 'some/action@main' },
    { line: 6, ref: 'other/action@abc1234' },
  ]);
});
