import { beforeEach, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import ImportPlacesScreen, {
  ImportDaysDocument,
  ImportPlacesDocument,
} from '../../app/(app)/trips/[id]/itinerary/import';
import { readPlacesIn } from '../lib/importer';
import type { FoundPlace } from '../lib/shared';
import { putSharedImport } from '../lib/sharedImport';
import { renderScreen } from './render';

jest.mock('../lib/importer', () => ({ readPlacesIn: jest.fn() }));

const read = jest.mocked(readPlacesIn);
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
const daysWith = (mapEnabled: boolean) => ({
  request: { query: ImportDaysDocument, variables: { id: 'trip-1' } },
  result: {
    data: {
      maps: { __typename: 'MapsConfig' as const, placesEnabled: true, mapEnabled },
      trip: {
        __typename: 'Trip' as const,
        id: 'trip-1',
        days: [{ __typename: 'Day' as const, id: 'd1', position: 0, date: '2030-05-01' }],
      },
    },
  },
});
const adds = (places: object[], scheduleNow: boolean, dayId: string | null = null) => ({
  request: {
    query: ImportPlacesDocument,
    variables: { tripId: 'trip-1', places, scheduleNow, dayId },
  },
  result: {
    data: {
      importPlaces: places.map((p, i) => ({
        __typename: 'Activity' as const,
        id: `a${i}`,
        place: (p as { googlePlaceId: string | null }).googlePlaceId
          ? { __typename: 'Place' as const, id: `p${i}` }
          : null,
      })),
    },
  },
});
const lx = {
  title: 'LX Factory',
  description: null,
  location: 'Alcântara',
  googlePlaceId: 'g-LX Factory',
};
const open = (params: Record<string, string>, mocks: object[] = [], mapEnabled = false) => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'trip-1', ...params });
  return renderScreen(<ImportPlacesScreen />, {
    inTrip: true,
    mocks: [daysWith(mapEnabled), ...mocks] as never,
  });
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('finds the places in a pasted text and adds the ticked ones as plans', async () => {
  read.mockResolvedValue({
    places: [place('LX Factory'), place('Belém Tower', { onTrip: true })],
    more: false,
    missed: 'link',
  });
  await open({}, [adds([lx], true)]);
  await fireEvent.changeText(
    screen.getByLabelText('Text or Google Maps links'),
    'LX Factory and Belém Tower',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  expect(await screen.findByText('2 places found')).toBeTruthy();
  expect(screen.getByText(/^Some links couldn’t be opened/)).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: /Belém Tower/, checked: false })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add 1 to Unplanned' }));
  expect(await screen.findByText('1 place added: Unplanned.')).toBeTruthy();
  expect(screen.getByText('Undo')).toBeTruthy();
  expect(router.dismissTo).toHaveBeenCalledWith({
    pathname: '/trips/[id]/itinerary',
    params: { id: 'trip-1' },
  });
});

test('from Proposals they become ideas, and it goes back there', async () => {
  read.mockResolvedValue({ places: [place('LX Factory')], more: false, missed: null });
  await open({ as: 'ideas', text: 'LX Factory' }, [adds([lx], false)]);
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Add 1 as an idea' }));
  expect(await screen.findByText('1 idea added to Proposals.')).toBeTruthy();
  expect(screen.getByText('Undo')).toBeTruthy();
  expect(router.navigate).toHaveBeenCalledWith({
    pathname: '/trips/[id]/proposals',
    params: { id: 'trip-1', added: 'a0' },
  });
});

test('a shared Google Maps link is read at once; a shared screenshot waits for a press', async () => {
  read.mockResolvedValue({ places: [place('LX Factory')], more: false, missed: null });
  putSharedImport({ files: [], text: 'https://maps.app.goo.gl/abc' });
  await open({ shared: '1' });
  expect(await screen.findByText('1 place found')).toBeTruthy();
  expect(read).toHaveBeenCalledWith('trip-1', expect.objectContaining({ pressed: false }));
  await screen.unmount();

  read.mockClear();
  putSharedImport({
    files: [{ uri: 'file:///shot.png', name: 'shot.png', mimeType: 'image/png', size: 10 }],
    text: null,
  });
  await open({ shared: '1' });
  expect(await screen.findByText('shot.png')).toBeTruthy();
  expect(read).not.toHaveBeenCalled();
});

test('a wrong place is added by name, on the day it was opened from', async () => {
  const wrong = place('LX Factory');
  wrong.match!.name = 'LX Hotel';
  read.mockResolvedValue({ places: [wrong], more: false, missed: null });
  await open({ text: 'LX Factory', day: 'd1' }, [
    adds([{ ...lx, googlePlaceId: null }], true, 'd1'),
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  expect(await screen.findByText(/^Google calls it .*LX Hotel/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Not this place: LX Factory' }));
  expect(screen.queryByText(/LX Hotel/)).toBeNull();
  await fireEvent.press(await screen.findByRole('button', { name: 'Add 1 to Day 1' }));
  expect(await screen.findByText(/^1 place added: Day 1/)).toBeTruthy();
});

test('Cancel stops the reading and keeps the text', async () => {
  let answer = (_: Awaited<ReturnType<typeof readPlacesIn>>) => {};
  read.mockReturnValue(new Promise((done) => (answer = done)));
  await open({ text: 'LX Factory' });
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  await act(async () => answer({ places: [place('LX Factory')], more: false, missed: null }));
  expect(screen.getByDisplayValue('LX Factory')).toBeTruthy();
  expect(screen.queryByText('1 place found')).toBeNull();
  expect(screen.queryByText('Discard this import?')).toBeNull();
  // pressed again, it shows that answer instead of asking twice
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  expect(await screen.findByText('1 place found')).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(1);
});

test('numbers the places as on the map, only where there is a map', async () => {
  read.mockResolvedValue({ places: [place('LX Factory')], more: false, missed: null });
  const link = { text: 'https://maps.app.goo.gl/abc' };
  await open(link, [], true);
  expect(await screen.findByText('LX Factory')).toBeTruthy();
  expect((await screen.findAllByText('1')).length).toBeGreaterThan(0);
  await screen.unmount();
  await open(link);
  expect(await screen.findByText('LX Factory')).toBeTruthy();
  expect(screen.queryByText('1')).toBeNull();
});

test('says why it could not be read and keeps the text', async () => {
  read.mockRejectedValue(new Error('That’s enough for today.'));
  await open({ text: 'Some places' });
  await fireEvent.press(screen.getByRole('button', { name: 'Find places' }));
  await waitFor(() => expect(screen.getByText('That’s enough for today.')).toBeTruthy());
  expect(screen.getByDisplayValue('Some places')).toBeTruthy();
});
