import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function Page({ undo, onAction }: { undo?: boolean; onAction: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast('Gone.', { action: { label: 'Undo', undo, onAction } })}>
        Remove
      </button>
      <input aria-label="What" />
    </>
  );
}
const page = (undo: boolean) => {
  const onAction = vi.fn();
  render(
    <ToastProvider>
      <Page undo={undo} onAction={onAction} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText('Remove'));
  return onAction;
};
const ctrlZ = (on: Element) => fireEvent.keyDown(on, { code: 'KeyZ', ctrlKey: true });

it('Ctrl+Z presses Undo, once, but not while typing', () => {
  const onAction = page(true);
  ctrlZ(screen.getByLabelText('What'));
  expect(onAction).not.toHaveBeenCalled();
  ctrlZ(document.body);
  ctrlZ(document.body);
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Gone.')).toBeNull();
});

it('leaves an action that takes nothing back to its button', () => {
  const onAction = page(false);
  ctrlZ(document.body);
  expect(onAction).not.toHaveBeenCalled();
});
