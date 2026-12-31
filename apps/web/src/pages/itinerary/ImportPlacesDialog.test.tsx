import { MockedProvider } from '@apollo/client/testing/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import type { FoundPlace } from '../../lib/importPlaces';
import { MapsConfigDocument } from '../../lib/maps';
import { ImportPlacesDialog, ImportPlacesDocument } from './ImportPlacesDialog';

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
  { startText = '', mocks = [] as object[] } = {},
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
  render(
    <StrictMode>
      <MockedProvider mocks={[config, ...mocks] as never}>
        <MemoryRouter>
          <Routes>
            <Route element={<Outlet context={{ trip: { id: 't1' } }} />}>
              <Route
                path="*"
                element={
                  <ImportPlacesDialog
                    as="plans"
                    days={[{ id: 'd1', position: 0, date: '2027-05-14' }]}
                    startText={startText}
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
  const onAdded = open(fetch, {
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
        result: { data: { importPlaces: [{ __typename: 'Activity', id: 'a1' }] } },
      },
    ],
  });
  type('LX Factory, Belém Tower and Manteigaria');
  fireEvent.click(await button('Find places'));
  expect((await box('LX Factory')).checked).toBe(true);
  expect((await box('Belém Tower')).checked).toBe(false);
  expect(screen.getByText(/There are more places in it/)).toBeTruthy();
  expect(await screen.findByText(/Not found on Google Maps/)).toBeTruthy();
  fireEvent.click(await box('Manteigaria'));

  // going back and forth doesn't ask again
  fireEvent.click(await button('Back'));
  fireEvent.click(await button('Find places'));
  expect((await box('Manteigaria')).checked).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);

  fireEvent.click(await button('Add 1 place'));
  await vi.waitFor(() =>
    expect(onAdded).toHaveBeenCalledWith({ ids: ['a1'], as: 'plans', day: null }),
  );
});

it('says why nothing came back, and keeps the text', async () => {
  open(answers(429, { error: 'That’s enough for today.' }));
  type('Some places');
  fireEvent.click(await button('Find places'));
  expect((await screen.findByRole('alert', { hidden: true })).textContent).toBe(
    'That’s enough for today.',
  );
  expect(screen.getByDisplayValue('Some places')).toBeTruthy();
});

it('reads a link to it at once only when that asks no AI', async () => {
  const fetch = answers(200, { places: [place('LX Factory')], more: false });
  open(fetch, { startText: 'https://maps.app.goo.gl/abc' });
  await box('LX Factory');
  expect(fetch).toHaveBeenCalledTimes(1);
  cleanup();
  fetch.mockClear();
  open(fetch, { startText: 'LX Factory https://maps.app.goo.gl/abc' });
  await button('Find places');
  expect(fetch).not.toHaveBeenCalled();
});
