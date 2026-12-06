import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SearchPanel } from './search-panel';

const form = (
  <form aria-label="Search flights">
    <input aria-label="Search note" />
    <input type="radio" aria-label="One way" data-autofocus="" />
    <input aria-label="Departure date" />
  </form>
);

describe('SearchPanel (GEN-15)', () => {
  it('shows only the form when there are no results yet', () => {
    render(
      <SearchPanel summary="CAI → DXB" collapsible={false}>
        {form}
      </SearchPanel>,
    );
    expect(
      screen.queryByRole('button', { name: /edit search/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('form').parentElement?.className ?? '',
    ).not.toContain('hidden');
  });

  it('folds the form into a summary on phones once there are results', () => {
    render(
      <SearchPanel summary="CAI → DXB · 1 adult" collapsible>
        {form}
      </SearchPanel>,
    );
    expect(screen.getByText('CAI → DXB · 1 adult')).toBeInTheDocument();
    const box = screen.getByRole('form').parentElement!;
    // Hidden on phones, always shown from md up.
    expect(box.className).toContain('hidden');
    expect(box.className).toContain('md:block');
    // The summary bar itself only exists below md.
    expect(
      screen.getByText('CAI → DXB · 1 adult').parentElement?.className,
    ).toContain('md:hidden');
  });

  it('opens the form on Edit search and puts focus on the field marked data-autofocus', () => {
    render(
      <SearchPanel summary="CAI → DXB" collapsible>
        {form}
      </SearchPanel>,
    );
    const edit = screen.getByRole('button', { name: /edit search/i });
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    expect(edit).toHaveAttribute(
      'aria-controls',
      screen.getByRole('form').parentElement!.id,
    );
    fireEvent.click(edit);
    const box = screen.getByRole('form').parentElement!;
    expect(box.className).toContain('block');
    expect(box.className).not.toContain('hidden');
    expect(document.activeElement).toBe(screen.getByLabelText('One way'));
  });

  it('closes again with Hide search and keeps focus on the toggle', () => {
    render(
      <SearchPanel summary="CAI → DXB" collapsible>
        {form}
      </SearchPanel>,
    );
    fireEvent.click(screen.getByRole('button', { name: /edit search/i }));
    const hide = screen.getByRole('button', { name: /hide search/i });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    hide.focus();
    fireEvent.click(hide);
    const edit = screen.getByRole('button', { name: /edit search/i });
    expect(edit).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('form').parentElement?.className).toContain(
      'hidden',
    );
    expect(document.activeElement).toBe(edit);
  });
});
