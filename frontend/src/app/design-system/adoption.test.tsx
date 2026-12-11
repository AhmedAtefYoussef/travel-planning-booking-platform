import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');

/** Files that used to carry their own select/button styling and now use the shared kit. */
const NATIVE_SELECT_FILES = [
  'features/budgets/ui/entry-form.tsx',
  'features/budgets/ui/transport-form.tsx',
  'features/budgets/ui/currency-form.tsx',
  'features/budgets/ui/public-budget.tsx',
  'features/checkout/ui/hotel-details-form.tsx',
  'features/admin/ui/filter-controls.tsx',
  'features/admin/ui/create-moderator-dialog.tsx',
  'features/admin/ui/create-provider-dialog.tsx',
];
const BUTTON_FILES = [
  'features/admin/ui/provider-picker.tsx',
  'features/blog-editor/ui/tag-input.tsx',
];

describe('shared UI kit adoption (GEN-17)', () => {
  it.each(NATIVE_SELECT_FILES)('%s uses the shared NativeSelect', (file) => {
    const source = readFileSync(join(SRC, file), 'utf8');
    expect(source).not.toMatch(/<select[\s>]/);
    expect(source).not.toMatch(/selectClass|SELECT_CLASS/);
  });

  it.each(BUTTON_FILES)('%s uses the shared Button', (file) => {
    expect(readFileSync(join(SRC, file), 'utf8')).not.toMatch(/<button[\s>]/);
  });
});
