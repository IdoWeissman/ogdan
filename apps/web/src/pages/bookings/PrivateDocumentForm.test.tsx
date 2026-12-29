import type { MockLink } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { beforeAll, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/Toast';
import type { TripContext } from '../../lib/trip';
import {
  CreatePrivateDocumentDocument,
  PrivateDocumentsDocument,
  UpdatePrivateDocumentDocument,
  type PrivateDocumentFull,
} from './documentQueries';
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
    startDate: '2030-05-01',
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
function open(
  mocks: MockLink.MockedResponse[] = [],
  props: Partial<Parameters<typeof PrivateDocumentForm>[0]> = {},
) {
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={context} />,
        children: [
          { path: '/', element: 'The page before' },
          {
            path: '/form',
            element: (
              <PrivateDocumentForm
                document={policy}
                onClose={vi.fn()}
                onSaved={vi.fn()}
                returnFocus={() => null}
                {...props}
              />
            ),
          },
        ],
      },
    ],
    { initialEntries: ['/', '/form'] },
  );
  const { container } = render(
    <MockedProvider mocks={mocks}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </MockedProvider>,
  );
  return { container, back: () => act(() => router.navigate(-1)) };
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
  fireEvent.click(screen.getByRole('button', { name: /^Fill in from this file/ }));
  const result = await screen.findByText(/^Filled in: Insurer/);
  // The scroll follows in an effect, which can run just after the text appears.
  await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(result.parentElement));
});

it("says when the emergency phone isn't a number, once it is typed", () => {
  open();
  const phone = screen.getByLabelText('Emergency phone');
  fireEvent.focus(phone);
  fireEvent.change(phone, { target: { value: 'call my agent' } });
  expect(phone).not.toHaveAttribute('aria-invalid');
  fireEvent.blur(phone);
  expect(phone).toHaveAttribute('aria-invalid', 'true');
  expect(phone).toHaveAccessibleDescription(/^This isn’t a phone number/);
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

it('warns about a missing country code once the number is typed, and still saves', () => {
  open();
  const phone = screen.getByLabelText('Emergency phone');
  fireEvent.focus(phone);
  fireEvent.change(phone, { target: { value: '03-555-0143' } });
  expect(phone).toHaveAccessibleDescription(/^With the country code/);
  fireEvent.blur(phone);
  expect(phone).toHaveAccessibleDescription(/^No country code/);
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

it('takes nothing more while it saves, gives the fields back when that fails, and keeps the focus', async () => {
  open([
    {
      request: { query: UpdatePrivateDocumentDocument, variables: () => true },
      error: new Error('offline'),
      delay: 50,
    },
  ]);
  const insurer = screen.getByLabelText('Insurer');
  fireEvent.change(insurer, { target: { value: 'Typed' } });
  insurer.focus();
  fireEvent.submit(insurer.closest('form')!);
  expect(insurer).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Saving…' })).toHaveFocus();
  await screen.findByRole('alert');
  expect(insurer).toBeEnabled();
  expect(insurer).toHaveValue('Typed');
});

it('moves through the types with the arrow keys, as one tab stop', () => {
  open();
  const insurance = screen.getByRole('radio', { name: 'Travel insurance' });
  fireEvent.keyDown(insurance, { key: 'ArrowRight' });
  const passport = screen.getByRole('radio', { name: 'Passport or ID' });
  expect(passport).toBeChecked();
  expect(passport).toHaveFocus();
  expect(
    screen
      .getAllByRole('radio')
      .filter((r) => r.closest('[aria-label="What is it?"]') && r.tabIndex === 0),
  ).toEqual([passport]);
});

it('says at once that a file cannot be stored, and leaves it out', async () => {
  const { container } = open();
  const input = container.querySelector('input[type=file]')!;
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'note.txt', { type: 'text/plain' })] },
  });
  expect(await screen.findByRole('alert')).toHaveTextContent(/^note\.txt: Only PDF/);
  expect(screen.queryByRole('button', { name: 'Remove note.txt' })).toBeNull();
  fireEvent.change(input, { target: { files: [new File(['x'], 'broken.pdf')] } });
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(/^broken\.pdf: This file is damaged/),
  );
});

it('keeps the keyboard focus on the button while a file is read', () => {
  vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
  open();
  const button = screen.getByRole('button', { name: /^Fill in from this file/ });
  button.focus();
  fireEvent.click(button);
  expect(screen.getByRole('button', { name: 'Reading the file…' })).toHaveFocus();
});

it('opens at who can see it, on the choice as it stands', () => {
  open([], { atSharing: true });
  expect(screen.getByRole('radio', { name: 'Only me' })).toHaveFocus();
  // Nothing else: the rest of the document isn't being changed.
  expect(screen.queryByLabelText('Insurer')).toBeNull();
});

it('says who can already see the details when a file fails, and closes instead of cancelling', async () => {
  const shared = { ...policy, sharedWithAll: true };
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  const { container } = open(
    [
      {
        request: { query: UpdatePrivateDocumentDocument, variables: () => true },
        result: {
          data: {
            updatePrivateDocument: {
              __typename: 'PrivateDocument',
              id: 'd1',
              sharedWithAll: true,
              sharedWith: [],
            },
          },
        },
      },
    ],
    { document: shared },
  );
  const file = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' });
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
  await screen.findByRole('button', { name: 'Remove receipt.pdf' });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /^The details are saved, but receipt\.pdf wasn’t: .*Everyone on the trip can already see the details\.$/,
  );
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

  // Something typed since would be lost, so it cancels again.
  fireEvent.change(screen.getByLabelText('Insurer'), { target: { value: 'Another' } });
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  vi.unstubAllGlobals();
});

it('keeps what was typed when the document was deleted meanwhile, and adds it as a new one', async () => {
  const onSaved = vi.fn();
  const created = vi.fn();
  open(
    [
      {
        request: { query: UpdatePrivateDocumentDocument, variables: () => true },
        result: {
          errors: [{ message: 'Document not found', extensions: { code: 'NOT_FOUND' } }],
        },
      },
      {
        request: {
          query: CreatePrivateDocumentDocument,
          variables: (v) => {
            created(v.input);
            return true;
          },
        },
        result: {
          data: {
            createPrivateDocument: {
              __typename: 'PrivateDocument',
              id: 'd2',
              sharedWithAll: false,
              sharedWith: [],
            },
          },
        },
      },
    ],
    { onSaved },
  );
  fireEvent.change(screen.getByLabelText('Insurer'), { target: { value: 'Typed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/^This document was deleted while/);
  expect(screen.queryByText('policy.pdf')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('d2'));
  expect(created).toHaveBeenCalledWith(expect.objectContaining({ issuer: 'Typed' }));
});

it('asks before Cancel throws away what was typed, and not otherwise', async () => {
  const onClose = vi.fn();
  open([], { onClose });
  fireEvent.change(screen.getByLabelText('Insurer'), { target: { value: 'Typed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('asks once before saving over what another device changed', async () => {
  const onSaved = vi.fn();
  const updated = vi.fn();
  const listed = {
    ...policy,
    __typename: 'PrivateDocument',
    isNew: false,
    title: null,
    issuer: 'Theirs',
    number: 'NEW-1',
    phone: null,
    validFrom: null,
    validUntil: null,
    notes: null,
    owner: { __typename: 'User', id: 'u1', name: 'Noa' },
    files: [],
  };
  open(
    [
      {
        request: { query: PrivateDocumentsDocument, variables: { id: 't1' } },
        result: { data: { trip: { __typename: 'Trip', id: 't1', privateDocuments: [listed] } } },
        maxUsageCount: 5,
      },
      {
        request: {
          query: UpdatePrivateDocumentDocument,
          variables: (v) => {
            updated(v.input);
            return true;
          },
        },
        result: {
          data: {
            updatePrivateDocument: {
              __typename: 'PrivateDocument',
              id: 'd1',
              sharedWithAll: false,
              sharedWith: [],
            },
          },
        },
      },
    ],
    { onSaved },
  );
  fireEvent.change(screen.getByLabelText('Insurer'), { target: { value: 'Mine' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /^Changed on another device meanwhile: Insurer\./,
  );
  expect(updated).not.toHaveBeenCalled();
  // What only the other device changed is taken.
  expect(screen.getByLabelText<HTMLInputElement>('Policy number').value).toBe('NEW-1');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith('d1'));
  expect(updated).toHaveBeenCalledWith({ issuer: 'Mine' });
});
