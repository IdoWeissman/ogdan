import { afterEach, expect, jest, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import ItineraryScreen, {
  ItineraryAgendaDocument,
  ItineraryDaysDocument,
} from '../../app/(app)/trips/[id]/itinerary/index';
import type { ItineraryAgendaQuery, ItineraryDaysQuery } from '../gql/graphql';
import { DayRouteLinks } from '../components/itinerary/DayRouteLinks';
import { dayRoute } from '../lib/shared';
import { renderScreen, trip, tripDatesFit } from './render';

afterEach(() => {
  jest.restoreAllMocks();
});

const stay = (title: string, over: { isCheckIn?: boolean; isCheckOut?: boolean } = {}) => ({
  __typename: 'StayNight' as const,
  night: 1,
  nights: 2,
  isCheckIn: false,
  isCheckOut: false,
  ...over,
  booking: {
    __typename: 'Booking' as const,
    id: title,
    title,
    location: `${title}, Lisbon`,
    address: null,
    place: null,
  },
});

test('a route that does not open can be tried again, and one by car says how to go by bus', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no app'));
  openURL.mockResolvedValue(undefined);
  const route = dayRoute({
    stops: ['Alfama', 'Belém', 'Sintra'].map((text) => ({ title: text, text })),
    fromHere: false,
    getAround: 'WALK_TRANSIT',
    maxStops: 9,
  })!;
  await renderScreen(<DayRouteLinks route={route} out={[]} today={false} />);
  expect(screen.getByText('For a bus or train, open a plan and use its Directions.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Directions for the day/));
  await fireEvent.press(await screen.findByText('Try again'));
  expect(openURL).toHaveBeenCalledTimes(2);
  expect(openURL).toHaveBeenLastCalledWith(route.parts[0]!.url);
});

test('in the evening of a free day between two stays, it leads to the next one', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-05-01T19:00:00Z'));
  const mocks = [
    {
      request: { query: ItineraryDaysDocument, variables: { id: trip.id } },
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            getAround: 'WALK_TRANSIT',
            days: [
              {
                __typename: 'Day',
                id: 'day-1',
                date: '2030-05-01',
                position: 0,
                activities: [],
                stay: stay('Old flat', { isCheckOut: true }),
                nextStay: stay('New flat', { isCheckIn: true }),
                carRental: null,
                bookingEntries: [],
              },
            ],
            unplannedActivities: [],
          },
        } satisfies ItineraryDaysQuery,
      },
    },
    {
      request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: 'day-1' } },
      result: {
        data: {
          __typename: 'Query',
          trip: { __typename: 'Trip', id: trip.id, agenda: [] },
        } satisfies ItineraryAgendaQuery,
      },
    },
    tripDatesFit,
  ];
  await renderScreen(<ItineraryScreen />, { inTrip: true, mocks });
  expect(await screen.findByLabelText(/^Directions to .*New flat/)).toBeTruthy();
});
