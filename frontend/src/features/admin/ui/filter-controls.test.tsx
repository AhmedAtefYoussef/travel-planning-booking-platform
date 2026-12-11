import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FilterSelect } from './filter-controls';

describe('FilterSelect uses the shared NativeSelect (GEN-17)', () => {
  it('stays labelled and defaults to the "all" option', () => {
    render(
      <FilterSelect
        name="role"
        label="Role"
        allLabel="All roles"
        options={[{ value: 'ADMIN', label: 'Admin' }]}
      />,
    );
    const select = screen.getByLabelText('Role');
    expect(select).toHaveValue('');
    expect(select).toHaveClass('h-9', 'rounded-lg');
    expect(screen.getByRole('option', { name: 'All roles' })).toBeVisible();
  });
});
