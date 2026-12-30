import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { expect, it, vi } from 'vitest';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';
import { SuggestBackupsDialog } from './SuggestBackupsDialog';

const plan = (backups: number) =>
  ({
    id: 'walk',
    title: 'Riverside walk',
    backups: Array.from({ length: backups }, (_, i) => ({ id: `b${i}` })),
  }) as unknown as ItineraryActivity;
const idea = (title: string) => ({
  __typename: 'SuggestedBackup' as const,
  title,
  why: `${title} is indoors.`,
  location: 'Chiado',
  durationMinutes: 90,
});
const says = (besides: string[], titles: string[]) => ({
  request: { query: SuggestBackupsDocument, variables: { planId: 'walk', besides } },
  result: { data: { suggestBackups: titles.map(idea) } },
});
const open = (mocks: object[], backups = 0) => {
  const onAdded = vi.fn(async () => undefined);
  render(
    <StrictMode>
      <MockedProvider mocks={mocks as never}>
        <SuggestBackupsDialog plan={plan(backups)} onClose={() => undefined} onAdded={onAdded} />
      </MockedProvider>
    </StrictMode>,
  );
  return onAdded;
};
const box = (name: string) =>
  screen.findByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name}`), hidden: true });

it('adds the ones ticked, also from a second round, with why they fit as their notes', async () => {
  const chosen = ['Bookshop', 'Fado'].map((title) => ({
    title,
    description: `${title} is indoors.`,
    location: 'Chiado',
    durationMinutes: 90,
  }));
  const added = [
    { __typename: 'Activity', id: 'a1', title: 'Bookshop' },
    { __typename: 'Activity', id: 'a2', title: 'Fado' },
  ];
  const onAdded = open([
    // one answer: opening asks once, also when React mounts twice
    says([], ['Tiles', 'Bookshop']),
    says(['Tiles', 'Bookshop'], ['Fado']),
    {
      request: { query: AddBackupsDocument, variables: { planId: 'walk', backups: chosen } },
      result: { data: { addBackups: added } },
    },
  ]);
  expect(screen.getByRole('status', { hidden: true }).textContent).toBe(
    'Finding things to do instead of Riverside walk…',
  );
  fireEvent.click(await box('Bookshop'));
  expect(screen.getAllByText(/about 1 h 30 min/)).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest others', hidden: true }));
  fireEvent.click(await box('Fado'));
  fireEvent.click(screen.getByRole('button', { name: 'Add 2 backups', hidden: true }));
  await vi.waitFor(() => expect(onAdded).toHaveBeenCalledWith(added));
});

it('takes no more than there is room for', async () => {
  open([says([], ['Tiles', 'Bookshop'])], 4);
  const add = await screen.findByRole<HTMLButtonElement>('button', {
    name: 'Add backups',
    hidden: true,
  });
  expect(add.disabled).toBe(true);
  fireEvent.click(await box('Tiles'));
  expect((await box('Bookshop')).disabled).toBe(true);
  expect(screen.getByText('No room for more: a plan can have 5 backups.')).toBeTruthy();
  fireEvent.click(await box('Tiles'));
  expect((await box('Bookshop')).disabled).toBe(false);
});

it('says why it failed, and can try again', async () => {
  open([
    {
      request: says([], []).request,
      result: { errors: [{ message: 'You’ve reached today’s assistant limit.' }] },
    },
    says([], ['Tiles']),
  ]);
  expect(await screen.findByText('You’ve reached today’s assistant limit.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again', hidden: true }));
  expect(screen.getByRole('button', { name: 'Trying again…', hidden: true })).toBeTruthy();
  expect(await box('Tiles')).toBeTruthy();
});
