import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as ExpoRouter from 'expo-router';
import { Linking } from 'react-native';
import DayPlanScreen from '../../app/(app)/trips/[id]/itinerary/day/[dayId]';
import {
  ItineraryAgendaDocument,
  ItineraryDaysDocument,
} from '../../app/(app)/trips/[id]/itinerary/index';
import {
  ArrangeMobileDayDocument,
  MobileArrangementDocument,
  MobileDayPlanDocument,
  UndoArrangeMobileDayDocument,
  UpdateMobilePlanningDocument,
  type DayPlan,
} from '../components/itinerary/dayPlan';
import { MobileTripForecastDocument } from '../components/itinerary/DayForecast';
import { RemovePlanDocument } from '../components/itinerary/usePlanActions';
import { AppPlacesOnDocument } from '../components/itinerary/TripPlaceField';
import type {
  ItineraryAgendaQuery,
  ItineraryDaysQuery,
  MobileArrangementQuery,
  MobileTripForecastQuery,
} from '../gql/graphql';
import { dayPlan, dayPlanMock, planIssue } from './dayPlanMocks';
import { failing, pending, renderScreen, trip, tripContext } from './render';

const ALWAYS = Number.POSITIVE_INFINITY;
const at = (id: string, lat: number, lng: number) => ({
  __typename: 'Place' as const,
  id,
  googlePlaceId: `google-${id}`,
  lat,
  lng,
});
const stayPlace = at('stay', 38.71, -9.12);
const [tower, castle] = [at('tower', 38.69, -9.21), at('castle', 38.713, -9.133)];

const stop = (
  id: string,
  title: string,
  start: string,
  end: string,
  place: ReturnType<typeof at> | null,
  rest: Partial<DayPlan['stops'][number]['activity']> = {},
): DayPlan['stops'][number] => ({
  __typename: 'PlanStop',
  activity: {
    __typename: 'Activity',
    id,
    title,
    startTime: start,
    partOfDay: null,
    durationMinutes: 90,
    booking: null,
    place,
    ...rest,
  },
  start,
  end,
  durationMinutes: 90,
  durationEstimated: false,
  travel: { __typename: 'TravelLeg', minutes: 38, mode: 'TRANSIT', estimated: true },
});
const stops = [
  stop('a', 'Belém Tower', '10:00', '11:30', tower),
  stop('b', 'Castle lookout', '11:45', '13:15', castle),
  stop('c', 'Riverside walk', '15:00', '16:30', null, { startTime: null, partOfDay: 'AFTERNOON' }),
];
const back = {
  __typename: 'TravelLeg' as const,
  minutes: 12,
  mode: 'WALK' as const,
  estimated: true,
};
const late = planIssue('Leaves 15 min for a 38 min trip', true, 'b');
const plan = dayPlanMock(stops, { issues: [late], backToStay: back });

const activity = (s: DayPlan['stops'][number]) => ({
  __typename: 'Activity' as const,
  id: s.activity.id,
  title: s.activity.title,
  description: null,
  link: null,
  location: null,
  startTime: s.activity.startTime ?? null,
  partOfDay: s.activity.partOfDay ?? null,
  durationMinutes: 90,
  costPerPerson: null,
  suggestedByAi: false,
  openWhenAdded: false,
  createdBy: { __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' },
  joining: [],
  notJoining: [],
  viewerJoining: null,
  place: s.activity.place ?? null,
  booking: null,
});
type DayActivities = NonNullable<ItineraryDaysQuery['trip']>['days'][number]['activities'];
const activities: DayActivities = stops.map((s) => ({
  ...activity(s),
  replacedBooking: null,
  backups: [],
}));

const daysMock = (list = [{ id: 'day-1' }], planned = activities) => ({
  request: { query: ItineraryDaysDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        assistantEnabled: true,
        getAround: 'WALK_TRANSIT',
        days: list.map(({ id }) => ({
          __typename: 'Day' as const,
          id,
          date: '2030-05-01',
          position: 0,
          activities: planned,
          stay: {
            __typename: 'StayNight' as const,
            night: 2,
            nights: 4,
            isCheckIn: false,
            isCheckOut: false,
            booking: {
              __typename: 'Booking' as const,
              id: 'stay-1',
              title: 'Casa do Largo',
              location: null,
              address: null,
              place: stayPlace,
            },
          },
          nextStay: null,
          carRental: null,
          bookingEntries: [
            {
              __typename: 'BookingEntry' as const,
              kind: 'BOOKING' as const,
              time: '20:00',
              plan: null,
              booking: {
                __typename: 'Booking' as const,
                id: 'b-1',
                type: 'EVENT' as const,
                title: 'Fado night',
                endLocal: '2030-05-01T22:30',
              },
              segment: null,
            },
          ],
        })),
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
  maxUsageCount: ALWAYS,
});
const days = daysMock();

const agenda = {
  request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: 'day-1' } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        agenda: [
          ...stops.map((s) => ({
            __typename: 'AgendaItem' as const,
            kind: 'ACTIVITY' as const,
            time: s.activity.startTime ?? null,
            title: s.activity.title,
            subtitle: null,
            booking: null,
            activity: {
              __typename: 'Activity' as const,
              id: s.activity.id,
              durationMinutes: 90,
              partOfDay: s.activity.partOfDay ?? null,
              place: s.activity.place ?? null,
              booking: null,
            },
          })),
          {
            __typename: 'AgendaItem' as const,
            kind: 'BOOKING' as const,
            time: '20:00',
            title: 'Fado night',
            subtitle: null,
            activity: null,
            booking: {
              __typename: 'Booking' as const,
              id: 'b-1',
              type: 'EVENT' as const,
              location: null,
              address: null,
              confirmationCode: null,
              endLocal: '2030-05-01T22:30',
              segments: [],
              place: null,
            },
          },
        ],
      },
    } satisfies ItineraryAgendaQuery,
  },
  maxUsageCount: ALWAYS,
};
const placesOff = {
  request: { query: AppPlacesOnDocument },
  result: {
    data: {
      __typename: 'Query' as const,
      maps: { __typename: 'MapsConfig' as const, placesEnabled: false },
    },
  },
};
const mocks = [days, agenda, plan, placesOff];

const variables = { id: trip.id, dayId: 'day-1' };
const suggests = (better: boolean, reason: string) => ({
  request: { query: MobileArrangementDocument, variables },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        day: {
          __typename: 'Day',
          id: 'day-1',
          arrangement: {
            __typename: 'DayArrangement',
            better,
            reason,
            plan: dayPlan([stops[1]!, stops[0]!, stops[2]!]),
          },
        },
      },
    } satisfies MobileArrangementQuery,
  },
});
const arranges = {
  request: { query: ArrangeMobileDayDocument, variables: { dayId: 'day-1' } },
  result: {
    data: {
      __typename: 'Mutation',
      arrangeDay: {
        __typename: 'Day',
        id: 'day-1',
        activities: [
          { __typename: 'Activity', id: 'b', startTime: '10:00' },
          { __typename: 'Activity', id: 'a', startTime: '12:10' },
          { __typename: 'Activity', id: 'c', startTime: null },
        ],
      },
    },
  },
};

const show = (list: Parameters<typeof renderScreen>[1] = {}) =>
  renderScreen(<DayPlanScreen />, { inTrip: true, mocks, ...list });

beforeEach(() => {
  jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id, dayId: 'day-1' });
});

describe('Day plan', () => {
  test('loading: skeletons and no error', async () => {
    await show({ mocks: [days, agenda, pending(plan)] });
    expect(
      (await screen.findAllByTestId('skeleton', { includeHiddenElements: true })).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('error: says what failed and offers to try again', async () => {
    await show({ mocks: [days, agenda, failing(MobileDayPlanDocument, variables)] });
    expect(await screen.findByText("We couldn't load this day's plan.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('a day no longer on the trip says so', async () => {
    // the API refuses the agenda and the plan of a day that is gone
    const refused = [ItineraryAgendaDocument, MobileDayPlanDocument].map((q) =>
      failing(q, variables),
    );
    await show({ mocks: [daysMock([]), ...refused] });
    expect(await screen.findByText(/^This day isn't on the trip anymore\./)).toBeTruthy();
  });

  test('the day in time order, with its travel, its bookings and what does not work', async () => {
    await show();
    expect(await screen.findByText('Day 1 · Wed, May 1')).toBeTruthy();
    expect(screen.getByText('Balanced pace · Walk & transit')).toBeTruthy();
    expect(screen.getByText('10:00–11:30')).toBeTruthy();
    expect(screen.getByText('Leaves 15 min for a 38 min trip')).toBeTruthy();
    // a part of the day says the word, and where it fits
    expect(screen.getByText(/^Afternoon/)).toBeTruthy();
    expect(screen.getByText(/fits around 15:00/)).toBeTruthy();
    expect(
      screen.getByLabelText('Event booking: Fado night, 20:00–22:30. Booked, time fixed'),
    ).toBeTruthy();
    expect(
      screen.getByText('About 12 min walk from Riverside walk back to where you stay'),
    ).toBeTruthy();
    expect(screen.getByText(/^Travel times are estimates from distance/)).toBeTruthy();
  });

  test("says the day's weather, or when it comes", async () => {
    await show({ mocks });
    // 2030-05-01 is far off
    expect(await screen.findByText('Forecast available on Wed, Apr 24')).toBeTruthy();
  });

  test('says the weather for the place, and on the plans it falls on', async () => {
    jest.useFakeTimers({ now: new Date('2030-04-30T10:00:00Z'), advanceTimers: true });
    try {
      const forecast = {
        request: { query: MobileTripForecastDocument, variables: { id: trip.id } },
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              forecast: [
                {
                  __typename: 'DayForecast',
                  date: '2030-05-01',
                  low: 10,
                  high: 14,
                  condition: 'STORM',
                  from: '09:00',
                  until: '14:00',
                  atTimes: false,
                  withRain: false,
                  sunrise: '07:30',
                  sunset: '18:00',
                },
              ],
            },
          } satisfies MobileTripForecastQuery,
        },
        maxUsageCount: ALWAYS,
      };
      await show({ mocks: [...mocks, forecast, suggests(true, 'Saves 25 min of travel')] });
      expect(await screen.findByText(/^Lisbon · Storms .?09:00–14:00/)).toBeTruthy();
      // the tower and the lookout, not the walk at 15:00
      expect(screen.getAllByText('Storms expected at this time')).toHaveLength(2);
      // what to do about it: another day, from the plan's sheet, or a backup, on Itinerary
      expect(screen.getByLabelText('Move to another day: Belém Tower')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Suggest an activity: Belém Tower'));
      expect(ExpoRouter.router.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/itinerary',
        params: { id: trip.id, day: 'day-1', suggest: 'a', from: 'plan' },
      });
      await fireEvent.press(screen.getByLabelText('Add a backup: Belém Tower'));
      expect(ExpoRouter.router.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/itinerary',
        params: { id: trip.id, day: 'day-1', activity: 'a', at: 'backups', from: 'plan' },
      });
      // the days open straight away, with their weather
      await fireEvent.press(screen.getByLabelText('Move to another day: Belém Tower'));
      expect(await screen.findByRole('radio', { name: /Unplanned/ })).toBeTruthy();
      await fireEvent.press(screen.getAllByLabelText('Close').at(-1)!);
      // once: not again on the way back from the form
      await fireEvent.press(screen.getByText('Edit'));
      expect(await screen.findByText('Edit plan')).toBeTruthy();
      await fireEvent.press(screen.getAllByLabelText('Close').at(-1)!);
      expect(await screen.findByText('Added by')).toBeTruthy();
      expect(screen.queryByRole('radio')).toBeNull();
      await fireEvent.press(screen.getAllByLabelText('Close').at(-1)!);
      // the suggested times are in the storm too
      await fireEvent.press(screen.getByText('Arrange this day'));
      expect(await screen.findByText('Use this order')).toBeTruthy();
      expect(
        screen.getAllByText('Storms expected at this time', { includeHiddenElements: true }),
      ).toHaveLength(4);
    } finally {
      jest.useRealTimers();
    }
  });

  test('a day with too few plans to move says why it has no Arrange this day', async () => {
    const booked = stop('d', 'Show', '18:00', '19:30', castle, {
      booking: { __typename: 'Booking', id: 'b-9' },
    });
    await show({ mocks: [days, agenda, dayPlanMock([stops[0]!, booked]), placesOff] });
    expect(await screen.findByText(/^Arranging this day needs two plans/)).toBeTruthy();
    expect(screen.queryByText('Arrange this day')).toBeNull();
  });

  test('a travel row opens its own leg in Google Maps, the way it says to go', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show();
    await fireEvent.press(
      await screen.findByLabelText(
        'About 38 min by transit. Directions to Castle lookout, opens Google Maps',
      ),
    );
    expect(openURL).toHaveBeenLastCalledWith(
      'https://www.google.com/maps/dir/?api=1&origin=38.69%2C-9.21&origin_place_id=google-tower&destination=38.713%2C-9.133&destination_place_id=google-castle&travelmode=transit',
    );
    // the walk has no place, so nobody knows where the way back starts
    expect(screen.getAllByRole('link', { name: /opens Google Maps/ })).toHaveLength(2);
    openURL.mockRestore();
  });

  test('Arrange this day shows the order first, and changes nothing until it is used', async () => {
    const noa = { ...trip.members[0]!, user: { ...trip.members[0]!.user, id: 'user-2' } };
    await show({
      mocks: [...mocks, suggests(true, 'Saves 25 min of travel'), arranges],
      context: { ...tripContext, trip: { ...trip, members: [...trip.members, noa] } },
    });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText('Saves 25 min of travel')).toBeTruthy();
    expect(screen.queryByText(/arranged\.$/)).toBeNull();
    // the bookings it goes around, and the old time beside a new one
    expect(screen.getByText('20:00–22:30 · Booked, time fixed')).toBeTruthy();
    expect(screen.getByText('This changes the day for everyone on the trip.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Use this order'));
    expect(await screen.findByText('Day 1 · Wed, May 1 arranged.')).toBeTruthy();
    expect(screen.queryByText('Use this order')).toBeNull();
  });

  test('a suggested order says the old time beside a new one', async () => {
    const earlier = suggests(true, 'Saves 25 min of travel');
    const first = { ...stops[1]!, start: '10:00', travel: null };
    earlier.result.data.trip.day.arrangement.plan = dayPlan([first, stops[0]!]);
    await show({ mocks: [...mocks, earlier] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText(/^was 11:45/)).toBeTruthy();
    expect(screen.queryByText(/was 10:00/)).toBeNull();
  });

  test('Undo puts back the order and the times from before', async () => {
    const undone = jest.fn(() => ({
      data: {
        __typename: 'Mutation' as const,
        undoArrangeDay: { __typename: 'Day' as const, id: 'day-1' },
      },
    }));
    const undo = {
      request: {
        query: UndoArrangeMobileDayDocument,
        variables: {
          dayId: 'day-1',
          stops: [
            { activityId: 'a', startTime: '10:00', arrangedTime: '12:10' },
            { activityId: 'b', startTime: '11:45', arrangedTime: '10:00' },
            { activityId: 'c', startTime: null, arrangedTime: null },
          ],
        },
      },
      result: undone,
    };
    await show({ mocks: [...mocks, suggests(true, 'Saves 25 min of travel'), arranges, undo] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    await fireEvent.press(await screen.findByText('Use this order'));
    await fireEvent.press(await screen.findByText('Undo'));
    expect(await screen.findByText('Day 1 · Wed, May 1 is back to the order it had.')).toBeTruthy();
    expect(undone).toHaveBeenCalled();
  });

  test('without a connection, Arrange this day says so', async () => {
    const offline = {
      request: { query: MobileArrangementDocument, variables },
      error: new TypeError('Network request failed'),
    };
    await show({ mocks: [...mocks, offline] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText(/^Couldn't reach Ogdan/)).toBeTruthy();
  });

  test('a day without places says why it has no travel times', async () => {
    // plans of their own: the cache would give these the places the day's other queries know
    const bare = stops.map((s) => ({
      ...s,
      activity: { ...s.activity, id: `bare-${s.activity.id}`, place: null },
    }));
    await show({ mocks: [days, agenda, dayPlanMock(bare), placesOff] });
    expect(await screen.findByText(/^Add places to the plans/)).toBeTruthy();
    expect(screen.queryByText('Arrange this day')).toBeNull();
  });

  test('today starts at what is on now, with what is over folded away', async () => {
    jest.useFakeTimers({ now: new Date('2030-05-01T11:00:00Z'), advanceTimers: true });
    try {
      await show();
      expect(await screen.findByText('Now')).toBeTruthy();
      expect(screen.getByLabelText(/^Happening now, 11:45–13:15, Castle lookout/)).toBeTruthy();
      expect(screen.getByText('Castle lookout')).toBeTruthy();
      expect(screen.queryByText('Belém Tower')).toBeNull();
      await fireEvent.press(screen.getByText('1 done earlier'));
      expect(screen.getByText('Belém Tower')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test('an order that could not be used stays open and says so', async () => {
    const refused = failing(ArrangeMobileDayDocument, { dayId: 'day-1' });
    await show({ mocks: [...mocks, suggests(true, 'Saves 25 min of travel'), refused] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    await fireEvent.press(await screen.findByText('Use this order'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Keep my order')).toBeTruthy();
  });

  test('a day already in a good order says so under the button', async () => {
    await show({ mocks: [...mocks, suggests(false, 'This order already works.')] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText('This order already works.')).toBeTruthy();
    expect(screen.queryByText('Use this order')).toBeNull();
  });

  test('what was said about the order goes away when the pace changes', async () => {
    const save = {
      request: {
        query: UpdateMobilePlanningDocument,
        variables: { tripId: trip.id, pace: 'RELAXED', getAround: 'WALK_TRANSIT' },
      },
      result: {
        data: {
          __typename: 'Mutation' as const,
          updateTripPlanning: {
            __typename: 'Trip' as const,
            id: trip.id,
            pace: 'RELAXED',
            getAround: 'WALK_TRANSIT',
          },
        },
      },
    };
    // the day as it was, then as it is at the new pace
    const { trip: planned } = plan.result.data;
    const relaxed = {
      ...plan,
      result: { data: { ...plan.result.data, trip: { ...planned, pace: 'RELAXED' as const } } },
    };
    const good = suggests(false, 'This order already works.');
    await show({
      mocks: [days, agenda, { ...plan, maxUsageCount: 1 }, relaxed, placesOff, good, save],
    });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText('This order already works.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Balanced pace · Walk & transit'));
    await fireEvent.press(await screen.findByText('Relaxed'));
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(screen.queryByText('This order already works.')).toBeNull());
  });

  test('Day planning changes the pace for the whole trip', async () => {
    const saved = jest.fn(() => ({
      data: {
        __typename: 'Mutation' as const,
        updateTripPlanning: {
          __typename: 'Trip' as const,
          id: trip.id,
          pace: 'RELAXED',
          getAround: 'WALK_TRANSIT',
        },
      },
    }));
    const save = {
      request: {
        query: UpdateMobilePlanningDocument,
        variables: { tripId: trip.id, pace: 'RELAXED', getAround: 'WALK_TRANSIT' },
      },
      result: saved,
    };
    await show({ mocks: [...mocks, save] });
    await fireEvent.press(await screen.findByText('Balanced pace · Walk & transit'));
    await fireEvent.press(await screen.findByText('Relaxed'));
    expect(screen.getByText('Up to 3 stops, from 10:00, about 6 h out')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Save')).toBeNull());
  });

  test('a viewer sees the plan and its settings, with nothing to change', async () => {
    await show({ context: { ...tripContext, canEdit: false, isOwner: false } });
    await fireEvent.press(await screen.findByText('Balanced pace · Walk & transit'));
    expect(await screen.findByText('Only editors and owners can change these.')).toBeTruthy();
    expect(screen.queryByText('Save')).toBeNull();
    expect(screen.queryByText('Arrange this day')).toBeNull();
    expect(screen.queryByText('Edit')).toBeNull();
  });

  test('a long trip is said once, by its travel row', async () => {
    const long = { ...planIssue('About 50 min walk from Belém Tower', false, 'b') };
    const far = dayPlanMock(stops, { issues: [{ ...long, kind: 'LONG_TRAVEL' }] });
    const order = suggests(true, 'Saves 25 min of travel');
    order.result.data.trip.day.arrangement.plan = dayPlan(stops, {
      issues: [{ ...long, kind: 'LONG_TRAVEL' }],
    });
    await show({ mocks: [days, agenda, far, placesOff, order] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    expect(await screen.findByText('Saves 25 min of travel')).toBeTruthy();
    expect(screen.queryByText(/50 min walk/)).toBeNull();
  });

  test('a card opens the plan, where Remove and Undo work as on Itinerary', async () => {
    const remove = {
      request: { query: RemovePlanDocument, variables: { activityId: 'b' } },
      result: { data: { __typename: 'Mutation' as const, removeActivity: true } },
    };
    await show({ mocks: [...mocks, remove] });
    await fireEvent.press(await screen.findByRole('button', { name: /^11:45–13:15, .*Castle/ }));
    expect(await screen.findByLabelText('Close')).toBeTruthy();
    await fireEvent.press(screen.getByText('Remove'));
    expect(
      await screen.findByText(/Castle lookout.*removed|Removed.*Castle lookout/i),
    ).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  test('backups stay out of the day, and go with their plan; what it replaced is still booked', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    const indoors = { ...activity(stop('x', 'Tile museum', '11:45', '13:15', null)) };
    const surf = {
      __typename: 'Booking' as const,
      id: 'b-9',
      title: 'Surfboard hire',
      confirmationCode: 'SB-40718',
    };
    const planned = activities.map((a) =>
      a.id === 'b' ? { ...a, backups: [indoors], replacedBooking: surf } : a,
    );
    const remove = {
      request: { query: RemovePlanDocument, variables: { activityId: 'b' } },
      result: { data: { __typename: 'Mutation' as const, removeActivity: true } },
    };
    await show({ mocks: [daysMock(undefined, planned), agenda, plan, placesOff, remove] });
    const card = await screen.findByRole('button', { name: /^11:45–13:15, .*Castle/ });
    expect(screen.queryByText(/Tile museum|Surfboard/)).toBeNull();
    await fireEvent.press(card);
    await fireEvent.press(await screen.findByText('Surfboard hire is still booked · SB-40718'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId: 'b-9' },
    });
    await fireEvent.press(card);
    await fireEvent.press(await screen.findByText('Remove'));
    expect(await screen.findByText('Castle lookout and its backup removed.')).toBeTruthy();
  });

  test('a viewer opens a plan too, with nothing to change in it', async () => {
    await show({ context: { ...tripContext, canEdit: false, isOwner: false } });
    await fireEvent.press(await screen.findByRole('button', { name: /^11:45–13:15, .*Castle/ }));
    expect(await screen.findByLabelText('Close')).toBeTruthy();
    expect(screen.queryByText('Remove')).toBeNull();
  });

  test('a suggested order waits for an open plan to close', async () => {
    const slow = { ...suggests(true, 'Saves 25 min of travel'), delay: 150 };
    await show({ mocks: [...mocks, slow] });
    await fireEvent.press(await screen.findByText('Arrange this day'));
    await fireEvent.press(screen.getByRole('button', { name: /^11:45–13:15, .*Castle/ }));
    await screen.findByLabelText('Close');
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText('Use this order')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(await screen.findByText('Use this order')).toBeTruthy();
  });

  test('a booking opens its own screen', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: /Fado night, 20:00/ }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId: 'b-1' },
    });
  });

  test('a plan that does not work out goes straight to another time', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Change time: Castle lookout'));
    expect((await screen.findByLabelText('What')).props.value).toBe('Castle lookout');
    // the others open their plan, which has Edit
    expect(screen.queryByLabelText('Change time: Belém Tower')).toBeNull();
  });

  test('a leg after a booking says where it is measured from', async () => {
    const early = { ...stops[1]!, start: '20:30', end: '22:00' };
    await show({ mocks: [days, agenda, dayPlanMock([stops[0]!, early]), placesOff] });
    expect(await screen.findByText('About 38 min by transit from Belém Tower')).toBeTruthy();
  });

  test('steps to the next day, and not before the first', async () => {
    const { router } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');
    await show({ mocks: [daysMock([{ id: 'day-1' }, { id: 'day-2' }]), agenda, plan, placesOff] });
    await screen.findByText('Castle lookout');
    await fireEvent.press(screen.getByLabelText('Next day'));
    expect(router.replace).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/itinerary/day/[dayId]',
      params: { id: trip.id, dayId: 'day-2' },
    });
    expect(screen.getByLabelText('Previous day').props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  test('editors can add a plan to the day', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Add plan'));
    expect((await screen.findByLabelText('What')).props.value).toBe('');
  });

  test('a day gone by warns about nothing and offers no new order', async () => {
    jest.useFakeTimers({ now: new Date('2030-05-03T10:00:00Z'), advanceTimers: true });
    try {
      await show();
      expect(await screen.findByText('Castle lookout')).toBeTruthy();
      expect(screen.queryByText('Leaves 15 min for a 38 min trip')).toBeNull();
      expect(screen.queryByText('Arrange this day')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
