import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultValues } from '../model/search-params';
import { ResultsToolbar } from './results-toolbar';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const values = { ...defaultValues(), destination: 'city:cairo' };

describe('ResultsToolbar (GEN-15)', () => {
  beforeEach(() => push.mockReset());

  it('applies the sort at once, without pressing Apply', () => {
    render(<ResultsToolbar values={values} currency="USD" />);
    fireEvent.change(screen.getByLabelText('Sort by'), {
      target: { value: 'rating' },
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0][0]).toContain('sort=rating');
  });

  it('applies the minimum rating at once', () => {
    render(<ResultsToolbar values={values} currency="USD" />);
    fireEvent.change(screen.getByLabelText('Minimum rating'), {
      target: { value: '4' },
    });
    expect(push.mock.calls[0][0]).toContain('minRating=4');
  });

  it('applies the price range with one button, as the flight toolbar does', () => {
    render(<ResultsToolbar values={values} currency="USD" />);
    fireEvent.change(screen.getByLabelText(/min price/i), {
      target: { value: '50' },
    });
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(push.mock.calls[0][0]).toContain('minPrice=50');
  });
});
