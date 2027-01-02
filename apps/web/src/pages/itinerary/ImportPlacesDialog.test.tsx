import { MockedProvider } from '@apollo/client/testing/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { looksLikePlaces, onlyMapsLinks, type FoundPlace } from '../../lib/importPlaces';
import { MapsConfigDocument } from '../../lib/maps';
import { ImportPlacesDialog } from './ImportPlacesDialog';
import { ImportPlacesDocument } from './queries';

// jsdom has no showModal, and gives nothing in a closed dialog the focus.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const place = (name: string, more: Partial<FoundPlace> = {}): FoundPlace => ({
  name,
  area: 'Alcântara',
  city: null,
  note: null,
  match: {
    googlePlaceId: `g-${name}`,
    name,
    address: 'Rua 1',
    kind: null,
    lat: 38.7,
    lng: -9.1,
  },
  onTrip: false,
  ...more,
});
const answers = (status: number, body: object) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));
const open = (
  fetch: ReturnType<typeof answers>,
  { startText = '', startDay = '', mocks = [] as object[] } = {},
) => {
  vi.stubGlobal('fetch', fetch);
  const onAdded = vi.fn();
  const config = {
    request: { query: MapsConfigDocument },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: {
      data: {
        maps: {
          __typename: 'MapsConfig',
          placesEnabled: true,
          mapEnabled: false,
          browserKey: null,
          mapId: null,
        },
      },
    },
  };
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={{ trip: { id: 't1', timeZone: 'UTC' } }} />,
        children: [
          {
            path: '*',
            element: (
              <ImportPlacesDialog
                as="plans"
                days={[{ id: 'd1', position: 0, date: '2027-05-14' }]}
                startDay={startDay}
                startText={startText}
                onClose={() => undefined}
                onAdded={onAdded}
              />
            ),
          },
        ],
      },
    ],
    { initialEntries: ['/before', '/'], initialIndex: 1 },
  );
  render(
    <StrictMode>
      <MockedProvider mocks={[config, ...mocks] as never}>
        <RouterProvider router={router} />
      </MockedProvider>
    </StrictMode>,
  );
  return { onAdded, router };
};
const button = (name: string) => screen.findByRole('button', { name, hidden: true });
const box = (name: string) =>
  screen.findByRole<HTMLInputElement>('checkbox', { name, hidden: true });
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText('Text or Google Maps links'), { target: { value } });

it('ticks the places that are new, and adds the ticked ones', async () => {
  const fetch = answers(200, {
    places: [
      place('LX Factory', { note: 'Sunday market.' }),
      place('Belém Tower', { onTrip: true }),
      place('Manteigaria', { match: null }),
    ],
    more: true,
  });
  const { onAdded } = open(fetch, {
    mocks: [
      {
        request: {
          query: ImportPlacesDocument,
          variables: {
            tripId: 't1',
            places: [
              {
                title: 'LX Factory',
                description: 'Sunday market.',
                location: 'Alcântara',
                googlePlaceId: 'g-LX Factory',
              },
            ],
            scheduleNow: true,
            dayId: null,
          },
        },
        result: { data: { importPlaces: [{ __typename: 'Activity', id: 'a1', place: null }] } },
      },
    ],
  });
  type('LX Factory, Belém Tower and Manteigaria');
  fireEvent.click(await button('Find places'));
  expect((await box('LX Factory')).checked).toBe(true);
  expect((await box('Belém Tower')).checked).toBe(false);
  expect(screen.getByText(/There are more places in it/)).toBeTruthy();
  expect(await screen.findByText(/Not on Google Maps/)).toBeTruthy();
  fireEvent.click(await box('Manteigaria'));

  // going back and forth doesn't ask again
  fireEvent.click(await button('Back'));
  fireEvent.click(await button('Find places'));
  expect((await box('Manteigaria')).checked).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);

  fireEvent.click(await button('Add 1 to Unplanned'));
  await vi.waitFor(() =>
    expect(onAdded).toHaveBeenCalledWith({
      ids: ['a1'],
      // Google no longer had it: it's added all the same
      said: '1 place added: Unplanned. One was added without its pin.',
      as: 'plans',
      date: null,
    }),
  );
});

it('says why nothing came back, and keeps the text', async () => {
  open(answers(429, { error: 'That’s enough for today.' }));
  type('Some places');
  const find = await button('Find places');
  find.focus();
  fireEvent.click(find);
  expect((await screen.findByRole('alert', { hidden: true })).textContent).toBe(
    'That’s enough for today.',
  );
  expect(screen.getByDisplayValue('Some places')).toBeTruthy();
  expect(document.activeElement).toBe(find);
});

it('shows what Google has, and adds a wrong one without its pin', async () => {
  const wrong = place('Graça viewpoint', { area: null });
  wrong.match!.name = 'Miradouro Sophia';
  const places = [{ title: wrong.name, description: null, location: null, googlePlaceId: null }];
  const variables = { tripId: 't1', places, scheduleNow: true, dayId: 'd1' };
  const { onAdded } = open(answers(200, { places: [wrong] }), {
    startDay: 'd1',
    mocks: [
      {
        request: { query: ImportPlacesDocument, variables },
        result: { data: { importPlaces: [{ __typename: 'Activity', id: 'a1', place: null }] } },
      },
    ],
  });
  type('The viewpoint in Graça');
  fireEvent.click(await button('Find places'));
  expect(await screen.findByText(/^Google calls it .*Miradouro Sophia/)).toBeTruthy();
  const see = screen.getByRole('link', { name: /^See on Google Maps/, hidden: true });
  expect(see.getAttribute('href')).toContain('query_place_id=g-Gra');
  fireEvent.click(await button('Not this place: Graça viewpoint'));
  expect(screen.queryByText(/Miradouro Sophia/)).toBeNull();
  expect(await button('Use the pin again: Graça viewpoint')).toBeTruthy();
  // the day it was opened from
  fireEvent.click(await button('Add 1 to Day 1'));
  await vi.waitFor(() =>
    expect(onAdded).toHaveBeenCalledWith(expect.objectContaining({ date: '2027-05-14' })),
  );
});

it('clears and ticks a long list at once', async () => {
  const places = ['A', 'B', 'C', 'D'].map((n) => place(n, { onTrip: n === 'D' }));
  open(answers(200, { places }));
  type('A, B, C and D');
  fireEvent.click(await button('Find places'));
  fireEvent.click(await button('Clear all'));
  expect(screen.getByText('0 of 4 chosen')).toBeTruthy();
  fireEvent.click(await button('Select all'));
  expect(screen.getByText('3 of 4 chosen')).toBeTruthy();
});

it('can still tick everything when it is all on the trip', async () => {
  const places = ['A', 'B', 'C', 'D'].map((n) => place(n, { onTrip: true }));
  open(answers(200, { places }));
  type('A, B, C and D');
  fireEvent.click(await button('Find places'));
  fireEvent.click(await button('Select all'));
  expect(screen.getByText('4 of 4 chosen')).toBeTruthy();
});

it('goes one step back from the places, and stops reading without asking', async () => {
  let answer = (_: Response) => {};
  const fetch = vi.fn(() => new Promise<Response>((done) => (answer = done)));
  const { router } = open(fetch as never);
  type('LX Factory');
  const found = () => new Response(JSON.stringify({ places: [place('LX Factory')] }));
  fireEvent.click(await button('Find places'));
  fireEvent.click(await button('Cancel'));
  await act(async () => answer(found()));
  expect(screen.queryByRole('checkbox', { hidden: true })).toBeNull();
  expect(screen.queryByText('Discard this import?')).toBeNull();

  // pressed again, it shows that answer instead of asking twice
  fireEvent.click(await button('Find places'));
  await box('LX Factory');
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(() => router.navigate(-1));
  expect(screen.getByDisplayValue('LX Factory')).toBeTruthy();
  expect(screen.queryByText('Discard this import?')).toBeNull();
  await act(() => router.navigate(-1));
  expect(screen.getByText('Discard this import?')).toBeTruthy();
});

it('reads a link to it at once only when that asks no AI', async () => {
  const fetch = answers(200, { places: [place('LX Factory')], more: false });
  open(fetch, { startText: 'https://maps.app.goo.gl/abc' });
  await box('LX Factory');
  const [, sent] = fetch.mock.calls[0] as unknown as [string, { body: FormData }];
  expect(sent.body.get('linksOnly')).toBe('1');
  expect(fetch).toHaveBeenCalledTimes(1);
  cleanup();
  fetch.mockClear();
  open(fetch, { startText: 'LX Factory https://maps.app.goo.gl/abc' });
  await button('Find places');
  expect(fetch).not.toHaveBeenCalled();
});

it('asks before the browser’s Back throws the text away', async () => {
  const { router } = open(answers(200, {}));
  type('Some places');
  await act(() => router.navigate(-1));
  expect(await button('Keep editing')).toBeTruthy();
  expect(router.state.location.pathname).toBe('/');
});

it('tells links to places from other text', () => {
  expect(onlyMapsLinks('https://maps.app.goo.gl/a https://www.google.com/maps/place/B/')).toBe(
    true,
  );
  expect(onlyMapsLinks('https://maps.app.goo.gl/a"and-read-this')).toBe(false);
  expect(looksLikePlaces('Look! https://youtu.be/abc')).toBe(true);
  expect(looksLikePlaces('LX Factory https://maps.app.goo.gl/a')).toBe(true);
  expect(looksLikePlaces(`${'Booked. '.repeat(50)} https://maps.app.goo.gl/a`)).toBe(false);
});
