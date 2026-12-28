import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setLocale } from '../lib/i18n/locale';
import { pageVersion, refreshPage } from '../lib/newVersion';
import { useHoldNotice } from '../lib/noticeHold';
import { Dialog } from './Dialog';
import { NewVersionNotice } from './NewVersionNotice';
import { ToastProvider, useToast } from './Toast';

// The page this tab started with, there before the code that reads it.
vi.hoisted(() => {
  document.head.innerHTML = `<script type="module" src="/assets/index-old.js"></script>
    <link rel="stylesheet" href="/assets/index-a.css">`;
});
vi.mock('../lib/newVersion', async (actual) => ({
  ...(await actual<object>()),
  refreshPage: vi.fn(),
}));

const page = (js: string, css = 'a') =>
  `<html><head><script type="module" crossorigin src="/assets/index-${js}.js"></script>
   <link rel="stylesheet" crossorigin href="/assets/index-${css}.css"></head></html>`;
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const MESSAGE = 'A new version of Ogdan is available';

let served: () => Promise<unknown>;
const serve = (html: string) => {
  served = async () => ({ ok: true, redirected: false, text: async () => html });
};
const fetched = vi.fn(() => served());

function Other() {
  const toast = useToast();
  return <button onClick={() => toast('Saved')}>save</button>;
}
function Form({ typed }: { typed: boolean }) {
  useHoldNotice(typed);
  return <input aria-label="Name" />;
}
const show = ({ open = false, typed = false } = {}) => (
  <ToastProvider notice={<NewVersionNotice />}>
    <main id="main" tabIndex={-1}>
      <Other />
      <Form typed={typed} />
    </main>
    <Dialog open={open} onClose={() => {}} title="Add expense">
      form
    </Dialog>
  </ToastProvider>
);
const comeBack = async (after = 2 * 60_000) => {
  await act(() => vi.advanceTimersByTimeAsync(after));
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetched);
  fetched.mockClear();
  vi.mocked(refreshPage).mockClear();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a change to the scripts or only the styles is a new version; other sites are ignored', () => {
  const v = pageVersion(parse(page('old')));
  expect(pageVersion(parse(page('old')))).toBe(v);
  expect(pageVersion(parse(page('new')))).not.toBe(v);
  expect(pageVersion(parse(page('old', 'b')))).not.toBe(v);
  expect(
    pageVersion(parse(page('old') + '<link rel="stylesheet" href="https://fonts.example/x.css">')),
  ).toBe(v);
  expect(pageVersion(parse('<p>Sign in to the Wi-Fi</p>'))).toBeNull();
});

test('says so on coming back to the tab, stays, and refreshes only when asked', async () => {
  serve(page('new'));
  render(show());
  await comeBack();
  expect(screen.getByText(MESSAGE)).toBeVisible();
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  fireEvent.click(screen.getByText('save'));
  expect(screen.getByText(MESSAGE)).toBeVisible();
  expect(refreshPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(refreshPage).toHaveBeenCalledOnce();
});

test('finds it in a tab that stays open, and not more than once a minute on returning', async () => {
  serve(page('new'));
  render(show());
  await comeBack(10_000);
  expect(fetched).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(30 * 60_000));
  expect(fetched).toHaveBeenCalledOnce();
  expect(screen.getByText(MESSAGE)).toBeVisible();
});

test('stays closed until there is a newer version still', async () => {
  serve(page('new'));
  render(show());
  await comeBack();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await comeBack();
  expect(screen.queryByText(MESSAGE)).toBeNull();
  serve(page('newer'));
  await comeBack();
  expect(screen.getByText(MESSAGE)).toBeVisible();
});

test('says nothing for the same version, offline, or a page that is not Ogdan', async () => {
  serve(page('old'));
  render(show());
  await comeBack();
  served = () => Promise.reject(new TypeError('Failed to fetch'));
  await comeBack();
  serve('<p>Sign in to the Wi-Fi</p>');
  await comeBack();
  expect(fetched).toHaveBeenCalledTimes(3);
  expect(screen.queryByText(MESSAGE)).toBeNull();
});

test('waits until an open dialog closes instead of covering its buttons', async () => {
  serve(page('new'));
  const { rerender } = render(show({ open: true }));
  await comeBack();
  expect(screen.queryByText(MESSAGE)).toBeNull();
  rerender(show());
  expect(screen.getByText(MESSAGE)).toBeVisible();
});

test('also looks when the window gets the focus back', async () => {
  serve(page('new'));
  render(show());
  await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));
  await act(async () => void window.dispatchEvent(new Event('focus')));
  expect(screen.getByText(MESSAGE)).toBeVisible();
});

test('waits while something typed is not saved', async () => {
  serve(page('new'));
  const { rerender } = render(show());
  await comeBack();
  expect(screen.getByText(MESSAGE)).toBeVisible();
  rerender(show({ typed: true }));
  expect(screen.queryByText(MESSAGE)).toBeNull();
  rerender(show());
  expect(screen.getByText(MESSAGE)).toBeVisible();
});

test('stays under the toasts, so its Refresh never moves', async () => {
  serve(page('new'));
  render(show());
  await comeBack();
  fireEvent.click(screen.getByText('save'));
  const saved = screen.getByText('Saved');
  expect(saved.compareDocumentPosition(screen.getByText(MESSAGE))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test('Escape closes it and gives the focus back', async () => {
  serve(page('new'));
  render(show());
  await comeBack();
  screen.getByLabelText('Name').focus();
  screen.getByRole('button', { name: 'Refresh' }).focus();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Refresh' }), { key: 'Escape' });
  expect(screen.queryByText(MESSAGE)).toBeNull();
  expect(screen.getByLabelText('Name')).toHaveFocus();
});

test('a language change keeps the toast that says so', async () => {
  serve(page('new'));
  render(show());
  await comeBack();
  fireEvent.click(screen.getByText('save'));
  act(() => setLocale('he'));
  expect(screen.getByText('יש גרסה חדשה של אוגדן')).toBeVisible();
  expect(screen.getByText('Saved')).toBeVisible();
  act(() => setLocale('en'));
});
