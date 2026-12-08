import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { push, toast, createPost } = vi.hoisted(() => ({
  push: vi.fn(),
  toast: { success: vi.fn() },
  createPost: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('../api/editor-api', () => ({ createPost }));

import { ApiError } from '@/shared/api/errors';
import { PostForm } from './post-form';

const validation = (fieldErrors: Record<string, string>) =>
  new ApiError({
    status: 400,
    code: 'VALIDATION_FAILED',
    message: 'Validation failed',
    fieldErrors,
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PostForm: writing a post (BLG-01, BLG-08)', () => {
  it('requires a title and a body before anything is sent (GEN-02)', async () => {
    render(<PostForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(
      await screen.findByText('Give your post a title.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Write something before saving.'),
    ).toBeInTheDocument();
    expect(createPost).not.toHaveBeenCalled();
  });

  it('shows live counters for the title and the body', async () => {
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    expect(screen.getByText('4 / 150')).toBeInTheDocument();
    expect(screen.getByText('0 / 20,000')).toBeInTheDocument();
  });

  it('publishes with the trimmed fields and tags, then opens My posts', async () => {
    createPost.mockResolvedValue({});
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), '  A week in Cairo ');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Day one.');
    await userEvent.type(screen.getByLabelText('Tags'), 'Egypt{Enter}food,');
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith({
        title: 'A week in Cairo',
        body: 'Day one.',
        tags: ['egypt', 'food'],
        status: 'PUBLISHED',
      }),
    );
    expect(toast.success).toHaveBeenCalledWith('Post published.');
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it("puts the API's field errors on the matching inputs", async () => {
    createPost.mockRejectedValue(
      validation({ title: 'title must be 1-150 characters' }),
    );
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(
      await screen.findByText('title must be 1-150 characters'),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('PostForm: failures (BLG-01, GEN-16)', () => {
  it('shows a failure that belongs to no field above the buttons', async () => {
    createPost.mockRejectedValue(
      new ApiError({
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
        message: 'The service is busy. Please try again.',
      }),
    );
    render(<PostForm />);
    await userEvent.type(screen.getByLabelText(/Title/), 'Nile');
    await userEvent.type(screen.getByLabelText(/Your story/), 'Boats.');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
