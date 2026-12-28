import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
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
  render(
    <MockedProvider mocks={[]}>
      <ToastProvider>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={context} />}>
              <Route
                index
                element={
                  <PrivateDocumentForm document={policy} onClose={vi.fn()} onSaved={vi.fn()} />
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </MockedProvider>,
  );
  expect(scrollIntoView).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Fill in from this file' }));
  const result = await screen.findByText(/^Filled in: Insurer/);
  // The scroll follows in an effect, which can run just after the text appears.
  await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(result.parentElement));
});
