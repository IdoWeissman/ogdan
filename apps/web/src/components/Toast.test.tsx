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
const ctrlZ = (on: Element, key = 'z', code = 'KeyZ') =>
  fireEvent.keyDown(on, { key, code, ctrlKey: true });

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

it('goes by the letter, and by the key where the keyboard has no z', () => {
  const onAction = page(true);
  // German: the key where Z is on others is Y, which redoes
  ctrlZ(document.body, 'y', 'KeyZ');
  expect(onAction).not.toHaveBeenCalled();
  ctrlZ(document.body, 'ז', 'KeyZ');
  expect(onAction).toHaveBeenCalledTimes(1);
});

it('can carry View beside Undo, and Ctrl+Z is still Undo', () => {
  const view = vi.fn();
  const undo = vi.fn();
  function Both() {
    const toast = useToast();
    const how = {
      also: { label: 'View', onAction: view },
      action: { label: 'Undo', undo: true, onAction: undo },
    };
    return <button onClick={() => toast('Added.', how)}>Add</button>;
  }
  render(
    <ToastProvider>
      <Both />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText('Add'));
  fireEvent.click(screen.getByText('View'));
  expect(view).toHaveBeenCalledTimes(1);
  // what it added can be looked at first
  expect(screen.queryByText('View')).toBeNull();
  expect(screen.getByText('Added.')).toBeTruthy();
  ctrlZ(document.body);
  expect(undo).toHaveBeenCalledTimes(1);
});
