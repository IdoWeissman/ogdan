import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { beforeAll, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/Toast';
import type { TripContext } from '../../lib/trip';
import type { PrivateDocumentFull } from './documentQueries';
import { PrivateDocumentForm } from './PrivateDocumentForm';

// jsdom lacks these.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

const context = {
  trip: {
    id: 't1',
    timeZone: 'Europe/Lisbon',
    endDate: '2030-05-05',
    members: [{ role: 'OWNER', user: { id: 'u1', name: 'Noa', email: 'noa@example.com' } }],
  },
  viewerId: 'u1',
  memberIndex: new Map([['u1', 0]]),
  canEdit: true,
  isOwner: true,
} as unknown as TripContext;

const policy = {
  id: 'd1',
  type: 'INSURANCE',
  isMine: true,
  sharedWithAll: false,
  sharedWith: [],
  files: [{ id: 'f1', fileName: 'policy.pdf', mimeType: 'application/pdf', sizeBytes: 900 }],
} as unknown as PrivateDocumentFull;

/** The form over the page it was opened from, so Back has somewhere to go. */
function open() {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={context} />,
        children: [
          { path: '/', element: 'The page before' },
          {
            path: '/form',
            element: <PrivateDocumentForm document={policy} onClose={vi.fn()} onSaved={vi.fn()} />,
          },
        ],
      },
    ],
    { initialEntries: ['/', '/form'] },
  );
  render(
    <MockedProvider mocks={[]}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </MockedProvider>,
  );
  return { back: () => act(() => router.navigate(-1)) };
}

it('asks before Back throws away what was typed', async () => {
  const { back } = open();
  fireEvent.change(screen.getByLabelText('Insurer'), { target: { value: 'Typed' } });
  await back();
  fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }));
  expect(screen.getByLabelText<HTMLInputElement>('Insurer').value).toBe('Typed');
  await back();
  fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  expect(await screen.findByText('The page before')).toBeTruthy();
});

it('goes Back at once when nothing was typed', async () => {
  const { back } = open();
  await back();
  expect(await screen.findByText('The page before')).toBeTruthy();
});

it('brings what a file filled in into view', async () => {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      issuer: 'Example Cover',
      number: null,
      phone: null,
      validFrom: null,
      validUntil: null,
      toCheck: [],
      canAskAi: false,
      tooLargeForAi: false,
    }),
  );
  open();
  expect(scrollIntoView).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Fill in from this file' }));
  const result = await screen.findByText(/^Filled in: Insurer/);
  // The scroll follows in an effect, which can run just after the text appears.
  await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(result.parentElement));
});
