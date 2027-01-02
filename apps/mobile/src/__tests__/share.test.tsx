import { beforeEach, expect, jest, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useShareIntentContext } from 'expo-share-intent';
import ShareScreen, { ShareTripsDocument } from '../../app/(app)/share';
import { renderScreen } from './render';

jest.mock('expo-share-intent', () => ({ useShareIntentContext: jest.fn() }));

const trips = {
  request: { query: ShareTripsDocument },
  result: {
    data: {
      trips: [
        {
          __typename: 'Trip' as const,
          id: 'trip-1',
          name: 'Lisbon',
          destination: 'Lisbon',
          startDate: '2030-05-01',
          endDate: '2030-05-05',
          timeZone: 'Europe/Lisbon',
          myRole: 'OWNER' as const,
        },
      ],
    },
  },
};
const share = (shareIntent: object) => {
  jest
    .mocked(useShareIntentContext)
    .mockReturnValue({ shareIntent, resetShareIntent: jest.fn() } as never);
  return renderScreen(<ShareScreen />, { mocks: [trips] as never });
};
const lisbon = () => screen.findByRole('button', { name: /^Lisbon/ });
const opened = (pathname: string) => {
  const to = jest.mocked(router.replace).mock.lastCall?.[0];
  expect(to).toMatchObject({ pathname, params: { id: 'trip-1' } });
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('a Google Maps link opens Import places', async () => {
  await share({ text: 'LX Factory https://maps.app.goo.gl/abc', files: null });
  await fireEvent.press(await lisbon());
  opened('/trips/[id]/itinerary/import');
});

test('a text that could be either waits for an answer', async () => {
  await share({ text: `${'Your room is booked. '.repeat(20)} https://maps.app.goo.gl/abc` });
  expect(screen.getByRole('radio', { name: 'A booking', checked: false })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Lisbon/ })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'A booking' }));
  await fireEvent.press(await lisbon());
  opened('/trips/[id]/bookings/add');
});

test('a screenshot asks what it is first', async () => {
  await share({ files: [{ path: '/a.png', fileName: 'a.png', mimeType: 'image/png' }] });
  expect(screen.queryByRole('button', { name: /^Lisbon/ })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Places to go' }));
  await fireEvent.press(await lisbon());
  opened('/trips/[id]/itinerary/import');
});

test('a PDF is a booking, without asking', async () => {
  await share({ files: [{ path: '/a.pdf', fileName: 'a.pdf', mimeType: 'application/pdf' }] });
  expect(screen.queryByText('Places to go')).toBeNull();
  await fireEvent.press(await lisbon());
  opened('/trips/[id]/bookings/add');
});
