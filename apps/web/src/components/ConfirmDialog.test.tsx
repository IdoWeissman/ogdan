import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

// jsdom lacks it.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});

it('works until what it does has settled', async () => {
  let done = () => {};
  const onConfirm = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
  render(
    <ConfirmDialog
      title="Delete it?"
      body=""
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Deleting…' }));
  expect(onConfirm).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await act(async () => done());
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
});

it('cannot be cancelled once it works, and says so', () => {
  const onClose = vi.fn();
  const props = {
    title: 'Delete it?',
    body: '',
    confirmLabel: 'Delete',
    onConfirm: vi.fn(),
    onClose,
  };
  const { rerender } = render(<ConfirmDialog {...props} busy />);
  expect(screen.getByRole('button', { name: 'Deleting…' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(onClose).not.toHaveBeenCalled();
  rerender(<ConfirmDialog {...props} error="No answer." />);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalledOnce();
});
