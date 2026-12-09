import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { ReviewForm } from './review-form';

describe('ReviewForm', () => {
  it('asks for a rating before submitting', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ReviewForm onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Choose a rating from 1 to 5 stars.',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('counts the characters while typing', async () => {
    const user = userEvent.setup();
    render(<ReviewForm onSubmit={vi.fn()} />);
    expect(screen.getByText('0 / 1000 characters')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Your review (optional)'), 'Lovely');

    expect(screen.getByText('6 / 1000 characters')).toBeInTheDocument();
  });

  it('offers the stars as a labelled radiogroup and submits the chosen values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ReviewForm onSubmit={onSubmit} />);

    expect(
      screen.getByRole('radiogroup', { name: /Your rating/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '4 stars: Very good' }));
    await user.type(screen.getByLabelText('Your review (optional)'), 'Quiet');
    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ rating: 4, text: 'Quiet' }),
    );
  });

  it('shows a friendly message when the API says the stay is not completed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'RESERVATION_NOT_COMPLETED',
        message: 'Reservation not completed',
      }),
    );
    render(<ReviewForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole('radio', { name: '5 stars: Excellent' }));
    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'after your check-out date',
    );
  });

  it('puts an API field error next to the text', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { text: 'Text is too long' },
      }),
    );
    render(<ReviewForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole('radio', { name: '3 stars: Good' }));
    await user.click(screen.getByRole('button', { name: 'Submit review' }));

    expect(await screen.findByText('Text is too long')).toBeInTheDocument();
    expect(screen.getByLabelText('Your review (optional)')).toBeInvalid();
  });

  it('does not save an edit without changes', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <ReviewForm
        initial={{ rating: 4, text: 'Nice' }}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Change the rating or the text',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('warns before the tab closes only while there are unsent edits (GEN-14)', async () => {
    const user = userEvent.setup();
    render(<ReviewForm onSubmit={vi.fn()} />);
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);

    await user.type(screen.getByLabelText('Your review (optional)'), 'Lovely');

    expect(leave()).toBe(true);
  });
});
