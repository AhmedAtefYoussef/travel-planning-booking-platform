import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TagInput } from './tag-input';

function Harness({
  initial = [],
  onProblem = () => {},
}: {
  initial?: string[];
  onProblem?: (message: string | null) => void;
}) {
  const [tags, setTags] = useState(initial);
  return (
    <>
      <label htmlFor="tags">Tags</label>
      <TagInput
        control={{ id: 'tags', 'aria-invalid': false }}
        value={tags}
        onChange={setTags}
        onProblem={onProblem}
      />
    </>
  );
}

describe('TagInput (BLG-08)', () => {
  it('adds a tag on Enter, on a comma and with the button, lowercased', async () => {
    render(<Harness />);
    const box = screen.getByLabelText('Tags');
    await userEvent.type(box, 'Egypt{Enter}Food,');
    await userEvent.type(box, 'Nile');
    await userEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    const list = screen.getByRole('list', { name: 'Tags on this post' });
    expect(list).toHaveTextContent('#egypt');
    expect(list).toHaveTextContent('#food');
    expect(list).toHaveTextContent('#nile');
    expect(box).toHaveValue('');
  });

  it('removes a tag with its own button', async () => {
    render(<Harness initial={['egypt', 'food']} />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove tag egypt' }),
    );
    expect(screen.queryByText('#egypt')).toBeNull();
    expect(screen.getByText('#food')).toBeInTheDocument();
  });

  it('reports a sixth tag and keeps the typed text', async () => {
    const onProblem = vi.fn();
    render(
      <Harness initial={['a', 'b', 'c', 'd', 'e']} onProblem={onProblem} />,
    );
    await userEvent.type(screen.getByLabelText('Tags'), 'f{Enter}');
    expect(onProblem).toHaveBeenLastCalledWith(
      'A post can have at most 5 tags.',
    );
    expect(screen.getByLabelText('Tags')).toHaveValue('f');
  });
});

describe('TagInput remove control uses the shared Button (GEN-17)', () => {
  it('keeps its accessible name and removes the tag', async () => {
    render(<Harness initial={['nile']} />);
    const remove = screen.getByRole('button', { name: 'Remove tag nile' });
    expect(remove).toHaveAttribute('data-slot', 'button');
    await userEvent.click(remove);
    expect(
      screen.queryByRole('button', { name: 'Remove tag nile' }),
    ).not.toBeInTheDocument();
  });
});
