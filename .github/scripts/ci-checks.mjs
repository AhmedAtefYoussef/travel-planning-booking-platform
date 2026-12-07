// Pure rules behind check-openapi-drift.mjs and check-action-pins.mjs (tested in ci-checks.test.mjs).

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'options', 'head'];

/** JSON with object keys sorted at every level, so key order never counts as a difference. */
export function canonicalJson(value) {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

function operations(spec) {
  const ops = new Map();
  for (const [path, item] of Object.entries(spec?.paths ?? {}))
    for (const method of METHODS)
      if (item?.[method])
        ops.set(`${method.toUpperCase()} ${path}`, canonicalJson(item[method]));
  return ops;
}

/**
 * Differences between the spec generated from the code and the committed snapshot:
 * operations added, removed or changed, and the names of other top-level sections that differ.
 */
export function openApiDrift(generated, committed) {
  const now = operations(generated);
  const was = operations(committed);
  const added = [...now.keys()].filter((k) => !was.has(k)).sort();
  const removed = [...was.keys()].filter((k) => !now.has(k)).sort();
  const changed = [...now.keys()]
    .filter((k) => was.has(k) && was.get(k) !== now.get(k))
    .sort();
  const sections = [
    ...new Set([
      ...Object.keys(generated ?? {}),
      ...Object.keys(committed ?? {}),
    ]),
  ]
    .filter((k) => k !== 'paths')
    .filter(
      (k) => canonicalJson(generated?.[k]) !== canonicalJson(committed?.[k]),
    )
    .sort();
  const pathLevel = [
    ...new Set([
      ...Object.keys(generated?.paths ?? {}),
      ...Object.keys(committed?.paths ?? {}),
    ]),
  ].filter((p) => {
    const strip = (item) =>
      Object.fromEntries(
        Object.entries(item ?? {}).filter(([k]) => !METHODS.includes(k)),
      );
    return (
      canonicalJson(strip(generated?.paths?.[p])) !==
      canonicalJson(strip(committed?.paths?.[p]))
    );
  });
  const inSync =
    !added.length &&
    !removed.length &&
    !changed.length &&
    !sections.length &&
    !pathLevel.length;
  return { inSync, added, removed, changed, sections, pathLevel };
}

const FULL_SHA = /^[0-9a-f]{40}$/;

/**
 * `uses:` lines of a workflow that do not pin a remote action to a full commit SHA.
 * Local actions (./...) and docker:// images are not GitHub action refs and are skipped.
 */
export function unpinnedActions(workflowText) {
  const found = [];
  workflowText.split(/\r?\n/).forEach((text, i) => {
    const m = /^\s*(?:-\s*)?uses:\s*['"]?([^\s'"#]+)/.exec(text);
    if (!m) return;
    const ref = m[1];
    if (ref.startsWith('./') || ref.startsWith('docker://')) return;
    const at = ref.lastIndexOf('@');
    const version = at === -1 ? '' : ref.slice(at + 1);
    if (!FULL_SHA.test(version)) found.push({ line: i + 1, ref });
  });
  return found;
}
