import { MockedProvider } from '@apollo/client/testing/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, type ComponentProps } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchStatus } from '../../lib/assistant';
import { forgetIdeas, keepIdeas, keptIdeas, NO_WISHES } from '../../lib/backups';
import { AddBackupsDocument, SuggestBackupsDocument, type ItineraryActivity } from './queries';
import { SuggestBackupsDialog } from './SuggestBackupsDialog';

vi.mock('../../lib/assistant', () => ({ fetchStatus: vi.fn() }));
const left = (remaining: number) =>
  vi.mocked(fetchStatus).mockResolvedValue({ enabled: true, semantic: true, remaining, limit: 30 });
beforeEach(() => {
  left(30);
  onAnswered.mockClear();
});
afterEach(() => {
  cleanup(); // closing keeps the ideas, so forget them after it
  forgetIdeas();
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
  onePlace: title !== 'Tiles',
  place: places[title] ?? null,
});
/** Bookshop was found open, Gallery without its hours; the others weren't checked, Tiles as an area. */
const places: Record<string, object> = {
  Bookshop: {
    __typename: 'SuggestedPlace',
    googlePlaceId: 'place-bookshop',
    openThen: true,
    metresAway: 6_200,
  },
  Gallery: {
    __typename: 'SuggestedPlace',
    googlePlaceId: 'place-gallery',
    openThen: null,
    metresAway: 430,
  },
};
const ANYTHING = { kinds: [] as string[], note: null as string | null };
const says = (besides: string[], titles: string[], wishes = ANYTHING) => ({
  request: { query: SuggestBackupsDocument, variables: { planId: 'walk', besides, wishes } },
  result: { data: { suggestBackups: titles.map(idea) } },
});
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }));
const ask = () => press('Suggest activities');
const onWrite = vi.fn();
const onAnswered = vi.fn();
const open = (
  mocks: object[],
  backups = 0,
  weather: ComponentProps<typeof SuggestBackupsDialog>['weather'] = null,
) => {
  const onAdded = vi.fn(async (_added: object[], _putBack: () => void) => undefined);
  render(
    <StrictMode>
      <MockedProvider mocks={mocks as never}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={{ trip: { id: 't1', destination: 'Lisbon' } }} />}>
              <Route
                path="*"
                element={
                  <SuggestBackupsDialog
                    plan={plan(backups)}
                    onClose={() => undefined}
                    onAdded={onAdded}
                    onWrite={onWrite}
                    onAnswered={onAnswered}
                    weather={weather}
                    returnFocus={() => null}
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
    openThen: title === 'Bookshop' ? true : null,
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
  expect(screen.getByRole('status', { hidden: true }).textContent).toBe('2 ideas.');
  fireEvent.click(screen.getByRole('button', { name: 'Suggest others', hidden: true }));
  fireEvent.click(await box('Fado'));
  fireEvent.click(screen.getByRole('button', { name: 'Add 2 backups', hidden: true }));
  await vi.waitFor(() => expect(onAdded).toHaveBeenCalledWith(added, expect.any(Function)));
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
  const message = 'No AI questions left today.';
  open([
    {
      request: says([], []).request,
      result: { errors: [{ message, extensions: { code: 'RATE_LIMITED' } }] },
    },
  ]);
  ask();
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again', hidden: true })).toBeNull();
  press('Write my own');
  expect(onWrite).toHaveBeenCalled();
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
  open([says([], ['Bookshop', 'Gallery', 'Tiles', 'Fado'])]);
  ask();
  await box('Bookshop');
  expect(screen.getByText('Open at 14:30 on Google Maps')).toBeTruthy();
  expect(screen.getByText(/· about 6 km from the plan · about 1 h 30 min/)).toBeTruthy();
  expect(screen.getByText('On Google Maps, hours not known')).toBeTruthy();
  expect(screen.getByText(/about 400 m from the plan/)).toBeTruthy();
  expect(screen.getByText('No set place')).toBeTruthy();
  expect(screen.getByText('Couldn’t be checked on Google Maps')).toBeTruthy();
  expect(screen.getByText(/Check prices and holiday hours before you go/)).toBeTruthy();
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
    says([], ['Fado'], music),
  ]);
  ask();
  await box('Tiles');
  press('Change what to look for');
  press('Music & shows');
  ask();
  expect(await screen.findByText('For your new search: Resting.')).toBeTruthy();
  expect(await box('Tiles')).toBeTruthy();
  expect(screen.getByText('Looking for: anything that fits')).toBeTruthy();
  // it tries what failed again, not what's listed
  press('Try again');
  await box('Fado');
  expect(screen.getByText('Looking for: Music & shows')).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: /^Tiles/, hidden: true })).toBeNull();
});

it('leads back to the form when nothing fits', async () => {
  open([
    {
      request: says([], []).request,
      result: {
        errors: [
          {
            message: 'Nothing fits.',
            extensions: { code: 'BAD_USER_INPUT', reason: 'NOTHING_FITS' },
          },
        ],
      },
    },
  ]);
  ask();
  expect(await screen.findByText('Nothing fits.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again', hidden: true })).toBeNull();
  press('Change what to look for');
  expect(screen.getByText('What do you feel like?')).toBeTruthy();
});

it('goes back to the same ideas when nothing was changed, without asking again', async () => {
  // a second answer isn't ready, so asking again would fail
  open([says([], ['Tiles'])]);
  ask();
  await box('Tiles');
  press('Change what to look for');
  expect(screen.getByText('New ideas replace the ones you didn’t tick.')).toBeTruthy();
  ask();
  expect(await box('Tiles')).toBeTruthy();
  expect(screen.queryByText(/^Finding things/)).toBeNull();
});

it('says why it failed while it was closed, once', async () => {
  open([
    {
      request: says([], []).request,
      result: { errors: [{ message: 'The AI is resting.' }] },
      delay: 20,
    },
  ]);
  ask();
  cleanup();
  await new Promise((done) => setTimeout(done, 50));
  open([]);
  expect(screen.getByText('The AI is resting.')).toBeTruthy();
  cleanup();
  open([]);
  expect(screen.queryByText('The AI is resting.')).toBeNull();
});

it('moves the keyboard to the first new idea, or to the way on when asking is over', async () => {
  const message = 'No AI questions left today.';
  open([
    says([], ['Tiles']),
    says(['Tiles'], ['Fado']),
    {
      request: says(['Tiles', 'Fado'], []).request,
      result: { errors: [{ message, extensions: { code: 'RATE_LIMITED' } }] },
    },
  ]);
  ask();
  await box('Tiles');
  // jsdom has no showModal, and a closed dialog takes no focus
  document.querySelector('dialog')!.open = true;
  const others = screen.getByRole('button', { name: 'Suggest others' });
  others.focus();
  fireEvent.click(others);
  const fado = await box('Fado');
  await vi.waitFor(() => expect(document.activeElement).toBe(fado));
  others.focus();
  fireEvent.click(others);
  await screen.findByText(message);
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Write my own'));
});

it('leads on from the limit under a list too, and says when there’s no room', async () => {
  const message = 'No AI questions left today.';
  open(
    [
      says([], ['Tiles', 'Fado']),
      {
        request: says(['Tiles', 'Fado'], []).request,
        result: { errors: [{ message, extensions: { code: 'RATE_LIMITED' } }] },
      },
    ],
    4,
  );
  ask();
  await box('Tiles');
  press('Suggest others');
  await screen.findByText(message);
  fireEvent.click(await box('Tiles'));
  expect(screen.getByText('No room for more: a plan can have 5 backups.')).toBeTruthy();
  onWrite.mockClear();
  press('Write my own');
  expect(onWrite).toHaveBeenCalled();
});

it('shows only what stays when it’s opened again while something else is asked for', async () => {
  const music = { kinds: ['SHOWS'], note: null };
  open([says([], ['Tiles', 'Bookshop']), { ...says(['Tiles'], ['Fado'], music), delay: 50 }]);
  ask();
  fireEvent.click(await box('Tiles'));
  press('Change what to look for');
  press('Music & shows');
  ask();
  cleanup();
  open([]);
  expect(await box('Tiles')).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: /^Bookshop/, hidden: true })).toBeNull();
  expect(await box('Fado')).toBeTruthy();
});

it('tells of an answer once it’s closed, and only then', async () => {
  open([{ ...says([], ['Tiles', 'Fado']), delay: 20 }]);
  ask();
  cleanup();
  await vi.waitFor(() => expect(onAnswered).toHaveBeenCalledExactlyOnceWith(2, 'walk,,14:30'));
  forgetIdeas();
  onAnswered.mockClear();
  // opened again before the answer came: it's on the screen
  open([{ ...says([], ['Tiles']), delay: 50 }]);
  ask();
  cleanup();
  open([]);
  await box('Tiles');
  expect(onAnswered).not.toHaveBeenCalled();
});

it('puts the ideas and the ticks back when adding them is undone', async () => {
  const onAdded = open([
    says([], ['Tiles', 'Fado']),
    {
      request: {
        query: AddBackupsDocument,
        variables: {
          planId: 'walk',
          backups: [
            {
              title: 'Fado',
              description: 'Fado is indoors.',
              location: 'Chiado',
              durationMinutes: 90,
              googlePlaceId: null,
              openThen: null,
            },
          ],
        },
      },
      result: { data: { addSuggestedBackups: [] } },
    },
  ]);
  ask();
  fireEvent.click(await box('Fado'));
  press('Add 1 backup');
  await vi.waitFor(() => expect(onAdded).toHaveBeenCalled());
  cleanup();
  expect(keptIdeas.size).toBe(0);
  const putBack = onAdded.mock.calls[0]![1];
  putBack();
  open([]);
  expect((await box('Fado')).checked).toBe(true);
  expect((await box('Tiles')).checked).toBe(false);
  // asked again meanwhile: those stay
  fireEvent.click(await box('Tiles'));
  putBack();
  expect(keptIdeas.values().next().value!.chosen.size).toBe(2);
});

it('says when the day’s questions run out, and leads on once they have', async () => {
  left(3);
  open([]);
  expect(await screen.findByText('3 AI questions left today, for this and Ask.')).toBeTruthy();
  cleanup();
  left(0);
  open([]);
  expect(await screen.findByText(/^No AI questions left today/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Suggest activities', hidden: true })).toBeNull();
  onWrite.mockClear();
  press('Write my own');
  expect(onWrite).toHaveBeenCalled();
});

it('counts the last questions by Suggest others too, which goes with them', async () => {
  left(1);
  open([says([], ['Tiles'])]);
  await screen.findByText('1 AI question left today, for this and Ask.');
  left(0);
  ask();
  await box('Tiles');
  expect(await screen.findByText(/^No AI questions left today/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Suggest others', hidden: true })).toBeNull();
});

it('says that the weather is taken into account, and tells the AI the same', async () => {
  const { query, variables } = says([], []).request;
  const rainy = { request: { query, variables: { ...variables, weather: 'RAIN' } } };
  open([{ ...rainy, result: says([], ['Tiles']).result }], 0, {
    condition: 'RAIN',
    message: 'Rain expected at this time',
  });
  expect(screen.getByText('Rain expected at this time, so the AI looks indoors.')).toBeTruthy();
  ask();
  expect(await box('Tiles')).toBeTruthy();
});

it('keeps the focus on Try again while a change is tried again with nothing ticked', async () => {
  const music = { kinds: ['SHOWS'], note: null };
  open([
    says([], ['Tiles']),
    { request: says([], [], music).request, result: { errors: [{ message: 'Resting.' }] } },
    { ...says([], ['Fado'], music), delay: 30 },
  ]);
  ask();
  await box('Tiles');
  document.querySelector('dialog')!.open = true;
  press('Change what to look for');
  press('Music & shows');
  ask();
  const again = await screen.findByRole('button', { name: 'Try again' });
  again.focus();
  fireEvent.click(again);
  await screen.findByText('Trying again…');
  expect(document.activeElement).toBe(again);
  const fado = await box('Fado');
  await vi.waitFor(() => expect(document.activeElement).toBe(fado));
});

it('leads on under the ideas too once the questions have run out', async () => {
  left(0);
  keepIdeas('walk,,14:30', {
    ideas: [{ title: 'Tiles', why: 'Indoors.', onePlace: true }],
    chosen: new Set(['Tiles']),
    wishes: NO_WISHES,
  });
  open([]);
  await box('Tiles');
  onWrite.mockClear();
  fireEvent.click(await screen.findByRole('button', { name: 'Write my own', hidden: true }));
  expect(onWrite).toHaveBeenCalled();
  expect((await box('Tiles')).checked).toBe(true);
});

it('says over the ideas that the weather was taken into account', async () => {
  const { query, variables } = says([], []).request;
  const rainy = { request: { query, variables: { ...variables, weather: 'RAIN' } } };
  open([{ ...rainy, result: says([], ['Tiles']).result }], 0, {
    condition: 'RAIN',
    message: 'Rain expected at this time',
  });
  ask();
  await box('Tiles');
  expect(
    screen.getByText('Looking for: anything that fits, under a roof because of the weather'),
  ).toBeTruthy();
});

it('asks again once rain is expected, and says so only of ideas that all know of it', async () => {
  const { query, variables } = says(['Tiles'], []).request;
  const rain = { condition: 'RAIN' as const, message: 'Rain expected at this time' };
  const inRain = (titles: string[], besides: string[]) => ({
    request: { query, variables: { ...variables, besides, weather: 'RAIN' } },
    result: says([], titles).result,
  });
  open([says([], ['Tiles'])]);
  ask();
  await box('Tiles');
  cleanup();
  // others come on top of ideas from a dry forecast
  open([inRain(['Fado'], ['Tiles']), inRain(['Jazz'], [])], 0, rain);
  press('Suggest others');
  await box('Fado');
  expect(screen.getByText('Looking for: anything that fits')).toBeTruthy();
  press('Change what to look for');
  ask();
  await box('Jazz');
  expect(screen.queryByRole('checkbox', { name: /^Tiles/, hidden: true })).toBeNull();
  expect(screen.getByText(/under a roof because of the weather$/)).toBeTruthy();
});
