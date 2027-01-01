import { MockedProvider } from '@apollo/client/testing/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { keptIdeas } from '../../lib/backups';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';
import { SuggestBackupsDialog } from './SuggestBackupsDialog';

afterEach(() => {
  cleanup(); // closing keeps the ideas, so forget them after it
  keptIdeas.clear();
});

const plan = (backups: number) =>
  ({
    id: 'walk',
    title: 'Riverside walk',
    startTime: '14:30',
    backups: Array.from({ length: backups }, (_, i) => ({ id: `b${i}` })),
  }) as unknown as ItineraryActivity;
const idea = (title: string) => ({
  __typename: 'SuggestedBackup' as const,
  title,
  why: `${title} is indoors.`,
  location: 'Chiado',
  durationMinutes: 90,
  place: places[title] ?? null,
});
/** Bookshop was found open, Gallery without its hours; the others weren't checked. */
const places: Record<string, object> = {
  Bookshop: { __typename: 'SuggestedPlace', googlePlaceId: 'place-bookshop', openThen: true },
  Gallery: { __typename: 'SuggestedPlace', googlePlaceId: 'place-gallery', openThen: null },
};
const ANYTHING = { kinds: [] as string[], note: null as string | null };
const says = (besides: string[], titles: string[], wishes = ANYTHING) => ({
  request: { query: SuggestBackupsDocument, variables: { planId: 'walk', besides, wishes } },
  result: { data: { suggestBackups: titles.map(idea) } },
});
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }));
const ask = () => press('Suggest activities');
const open = (mocks: object[], backups = 0) => {
  const onAdded = vi.fn(async () => undefined);
  render(
    <StrictMode>
      <MockedProvider mocks={mocks as never}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={{ trip: { destination: 'Lisbon' } }} />}>
              <Route
                path="*"
                element={
                  <SuggestBackupsDialog
                    plan={plan(backups)}
                    onClose={() => undefined}
                    onAdded={onAdded}
                  />
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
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
    googlePlaceId: title === 'Bookshop' ? 'place-bookshop' : null,
  }));
  const added = [
    { __typename: 'Activity', id: 'a1', title: 'Bookshop' },
    { __typename: 'Activity', id: 'a2', title: 'Fado' },
  ];
  const onAdded = open([
    says([], ['Tiles', 'Bookshop']),
    says(['Tiles', 'Bookshop'], ['Fado']),
    {
      request: { query: AddBackupsDocument, variables: { planId: 'walk', backups: chosen } },
      result: { data: { addSuggestedBackups: added } },
    },
  ]);
  expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
  ask();
  expect(screen.getByRole('status', { hidden: true }).textContent).toBe(
    'Finding things to do instead of Riverside walk…',
  );
  expect(screen.getByText('14:30, instead of Riverside walk')).toBeTruthy();
  fireEvent.click(await box('Bookshop'));
  expect(screen.getAllByText(/about 1 h 30 min/)).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest others', hidden: true }));
  fireEvent.click(await box('Fado'));
  fireEvent.click(screen.getByRole('button', { name: 'Add 2 backups', hidden: true }));
  await vi.waitFor(() => expect(onAdded).toHaveBeenCalledWith(added));
});

it('takes no more than there is room for', async () => {
  open([says([], ['Tiles', 'Bookshop'])], 4);
  ask();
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
      result: { errors: [{ message: 'The AI is resting.' }] },
    },
    says([], ['Tiles']),
  ]);
  ask();
  expect(await screen.findByText('The AI is resting.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again', hidden: true }));
  expect(screen.getByRole('button', { name: 'Trying again…', hidden: true })).toBeTruthy();
  expect(await box('Tiles')).toBeTruthy();
});

it('offers no other try once the day’s questions are used up', async () => {
  const message = 'You’ve reached today’s assistant limit.';
  open([
    {
      request: says([], []).request,
      result: { errors: [{ message, extensions: { code: 'RATE_LIMITED' } }] },
    },
  ]);
  ask();
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again', hidden: true })).toBeNull();
});

it('keeps the ideas and the choice when it’s closed, without asking again', async () => {
  open([says([], ['Tiles', 'Bookshop'])]);
  ask();
  fireEvent.click(await box('Tiles'));
  cleanup();
  // no answer is ready, so asking again would fail
  open([]);
  expect((await box('Tiles')).checked).toBe(true);
  expect(screen.getByRole('button', { name: 'Add 1 backup', hidden: true })).toBeTruthy();
  expect(
    screen.getByRole<HTMLAnchorElement>('link', { name: /^Look it up: Tiles/, hidden: true }).href,
  ).toContain('query=Tiles%2C+Chiado%2C+Lisbon');
});

it('asks for what they feel like, and for something else keeps only what’s ticked', async () => {
  const food = { kinds: ['FOOD', 'KIDS'], note: 'not too expensive' };
  const shows = { ...food, kinds: ['SHOWS', 'KIDS'] };
  open([says([], ['Tiles', 'Bookshop'], food), says(['Bookshop'], ['Fado'], shows)]);
  press('Good for kids');
  press('Food & drink');
  const note = screen.getByLabelText('Anything else? (optional)');
  fireEvent.change(note, { target: { value: ' not too expensive ' } });
  fireEvent.keyDown(note, { key: 'Enter' });
  fireEvent.click(await box('Bookshop'));
  const line = /^Looking for: /;
  expect(screen.getByText(line).textContent).toBe(
    'Looking for: Food & drink, Good for kids, not too expensive',
  );
  // leaving the form takes back what was changed in it
  press('Change what to look for');
  press('Food & drink');
  press('Back to the ideas');
  expect(screen.getByText(line).textContent).toContain('Food & drink');
  press('Change what to look for');
  press('Food & drink');
  press('Music & shows');
  ask();
  await box('Fado');
  expect(screen.queryByRole('checkbox', { name: /^Tiles/, hidden: true })).toBeNull();
  expect((await box('Bookshop')).checked).toBe(true);
});

it('says what Google Maps knows about each, and opens the place it found', async () => {
  open([says([], ['Bookshop', 'Gallery', 'Tiles'])]);
  ask();
  await box('Bookshop');
  expect(screen.getByText('On Google Maps, open then')).toBeTruthy();
  expect(screen.getByText('On Google Maps, hours not known')).toBeTruthy();
  expect(screen.getByText('Not checked on Google Maps')).toBeTruthy();
  const link = (title: string) =>
    screen.getByRole<HTMLAnchorElement>('link', {
      name: new RegExp(`^Look it up: ${title}`),
      hidden: true,
    }).href;
  expect(link('Bookshop')).toContain('query_place_id=place-bookshop');
  expect(link('Tiles')).not.toContain('query_place_id');
});

it('waits for the same answer when it’s closed while asking and opened again', async () => {
  open([{ ...says([], ['Tiles']), delay: 50 }]);
  ask();
  cleanup();
  // no answer is ready, so asking again would fail
  open([]);
  expect(screen.queryByRole('button', { name: 'Suggest activities', hidden: true })).toBeNull();
  expect(await box('Tiles')).toBeTruthy();
});

it('keeps the ideas, and what they’re for, when asking for something else fails', async () => {
  const music = { kinds: ['SHOWS'], note: null };
  open([
    says([], ['Tiles']),
    { request: says([], [], music).request, result: { errors: [{ message: 'Resting.' }] } },
  ]);
  ask();
  await box('Tiles');
  press('Change what to look for');
  press('Music & shows');
  ask();
  expect(await screen.findByText('Resting.')).toBeTruthy();
  expect(await box('Tiles')).toBeTruthy();
  expect(screen.getByText('Looking for: anything that fits')).toBeTruthy();
});
