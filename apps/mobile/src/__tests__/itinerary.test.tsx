import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as ExpoRouter from 'expo-router';
import { GraphQLError } from 'graphql';
import { Linking } from 'react-native';
import { AgendaRow, splitCode } from '../components/AgendaRow';
import ItineraryScreen, {
  ItineraryAgendaDocument,
  ItineraryDaysDocument,
  SwitchPlanDocument,
} from '../../app/(app)/trips/[id]/itinerary/index';
import {
  BackupSwipe,
  PlanBackupIdeasDocument,
  SetPlanBackupDocument,
} from '../components/itinerary/Backups';
import {
  AddPlanBackupsDocument,
  SuggestPlanBackupsDocument,
} from '../components/itinerary/SuggestBackupsSheet';
import { MobileTripForecastDocument } from '../components/itinerary/DayForecast';
import { AddPlanDocument } from '../components/itinerary/PlanForm';
import { AppPlacesOnDocument } from '../components/itinerary/TripPlaceField';
import { assistant } from '../lib/assistant';
import { forgetIdeas } from '../lib/shared';
import type {
  ItineraryAgendaQuery,
  ItineraryDaysQuery,
  MobilePlanFragment,
  MobileTripForecastQuery,
} from '../gql/graphql';
import { SetJoiningDocument } from '../components/itinerary/WhosJoining';
import { dayPlanMock, planIssue } from './dayPlanMocks';
import { MobileDayPlanDocument } from '../components/itinerary/dayPlan';
import { RemovePlanDocument } from '../components/itinerary/usePlanActions';
import {
  failing,
  networkError,
  renderScreen,
  trip,
  tripContext,
  tripDatesFit,
  pending,
} from './render';

const day = {
  __typename: 'Day' as const,
  id: 'day-1',
  date: '2030-05-01',
  position: 0,
  activities: [],
  stay: null,
  nextStay: null,
  carRental: null,
  bookingEntries: [],
};

const days = {
  request: { query: ItineraryDaysDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        assistantEnabled: true,
        getAround: 'WALK_TRANSIT',
        days: [day],
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
};

// A day between check-in and check-out, and between the car's pick-up and return.
const midTrip = {
  ...days,
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        assistantEnabled: true,
        getAround: 'WALK_TRANSIT' as const,
        days: [
          {
            ...day,
            stay: {
              __typename: 'StayNight' as const,
              night: 3,
              nights: 5,
              isCheckIn: false,
              isCheckOut: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'stay-1',
                title: 'Casa do Largo',
                location: null,
                address: null,
                place: null,
              },
            },
            carRental: {
              __typename: 'CarRentalDay' as const,
              day: 2,
              days: 3,
              isPickUp: false,
              isDropOff: false,
              booking: {
                __typename: 'Booking' as const,
                id: 'car-1',
                title: 'Car rental · Drive Example',
                endLocal: '2030-05-02T14:00',
              },
            },
          },
        ],
        unplannedActivities: [],
      },
    } satisfies ItineraryDaysQuery,
  },
};

const emptyAgenda = {
  request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: day.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, agenda: [] },
    } satisfies ItineraryAgendaQuery,
  },
};

// Today's sight, at a real place: its row opens the place's details.
const placedAgenda = {
  ...emptyAgenda,
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        agenda: [
          {
            __typename: 'AgendaItem' as const,
            kind: 'BOOKING' as const,
            time: '09:30',
            title: 'Pena Palace',
            subtitle: 'Timed entry · 4 adults',
            booking: {
              __typename: 'Booking' as const,
              id: 'b-1',
              type: 'ATTRACTION' as const,
              location: 'Pena Palace',
              address: null,
              confirmationCode: null,
              endLocal: null,
              segments: [],
              place: {
                __typename: 'Place' as const,
                id: 'place-1',
                googlePlaceId: 'demo_pena_palace',
                lat: 38.7876,
                lng: -9.3906,
              },
            },
            activity: null,
          },
        ],
      },
    } satisfies ItineraryAgendaQuery,
  },
};

// No place search in these tests: What is a plain title.
const placesOff = {
  request: { query: AppPlacesOnDocument },
  result: {
    data: {
      __typename: 'Query' as const,
      maps: { __typename: 'MapsConfig' as const, placesEnabled: false },
    },
  },
};

// A plan with notes, on a day of its own.
const museum = {
  __typename: 'Activity' as const,
  id: 'plan-1',
  title: 'Tile museum',
  description: 'Bring the student cards.',
  link: 'https://museum.example.com/tickets',
  location: 'Rua da Madre de Deus',
  startTime: '11:00',
  partOfDay: null,
  durationMinutes: 90,
  costPerPerson: '0.00',
  suggestedByAi: false,
  openWhenAdded: false,
  createdBy: { __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' },
  joining: [],
  notJoining: [],
  viewerJoining: null,
  place: null,
  booking: null,
  replacedBooking: null,
  backups: [],
};
const museumStop = {
  __typename: 'PlanStop' as const,
  activity: {
    __typename: 'Activity' as const,
    id: museum.id,
    title: museum.title,
    startTime: museum.startTime as string | null,
    partOfDay: null as 'AFTERNOON' | null,
    durationMinutes: museum.durationMinutes,
    booking: null,
    place: null,
  },
  start: '11:00',
  end: '12:30',
  durationMinutes: 90,
  durationEstimated: false,
  travel: null,
};
const planned = [
  {
    ...days,
    result: {
      data: {
        __typename: 'Query',
        trip: {
          __typename: 'Trip',
          id: trip.id,
          assistantEnabled: true,
          getAround: 'WALK_TRANSIT' as const,
          days: [{ ...day, activities: [museum] }],
          unplannedActivities: [],
        },
      } satisfies ItineraryDaysQuery,
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    ...emptyAgenda,
    result: {
      data: {
        __typename: 'Query',
        trip: {
          __typename: 'Trip',
          id: trip.id,
          agenda: [
            {
              __typename: 'AgendaItem' as const,
              kind: 'ACTIVITY' as const,
              time: '11:00',
              title: museum.title,
              subtitle: museum.location,
              booking: null,
              activity: {
                __typename: 'Activity' as const,
                id: museum.id,
                durationMinutes: museum.durationMinutes,
                partOfDay: null,
                place: null,
                booking: null,
              },
            },
          ],
        },
      } satisfies ItineraryAgendaQuery,
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  tripDatesFit,
  placesOff,
];

describe('Itinerary', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [pending(days), emptyAgenda, tripDatesFit],
    });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(2);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty day: invites the first plan', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    expect(screen.getByText('Add a plan')).toBeTruthy();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [failing(ItineraryDaysDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the itinerary.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('error loading the day: says which part failed', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, failing(ItineraryAgendaDocument, { id: trip.id, dayId: day.id }), tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load this day's plan.")).toBeTruthy();
  });

  test('a day mid-stay and mid-rental: says which night and which car day', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [midTrip, emptyAgenda, tripDatesFit],
    });
    expect(await screen.findByLabelText('Stay: Night 3 of 5 · Casa do Largo')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Rental car: Day 2 of 3 · Car rental · Drive Example · return Thu, May 2',
      ),
    ).toBeTruthy();
  });

  test('a booking row opens the booking, and Place details its place', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, placedAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Place details')).toBeTruthy();
    await fireEvent.press(screen.getByText('Pena Palace'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/bookings/[bookingId]',
      params: { id: trip.id, bookingId: 'b-1' },
    });
    await fireEvent.press(screen.getByText('Place details'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/itinerary/place/[placeId]',
      params: { id: trip.id, placeId: 'place-1', title: 'Pena Palace' },
    });
  });

  test('the day opens as one route in Google Maps, and says what it leaves out', async () => {
    const plan = (id: string, location: string | null, viewerJoining: boolean | null = null) => ({
      ...museum,
      id,
      title: `Plan ${id}`,
      location,
      viewerJoining,
      notJoining:
        viewerJoining === false
          ? [{ __typename: 'User' as const, id: 'user-1', name: 'Maya Cohen' }]
          : [],
    });
    const plans = [
      plan('a', 'Alfama'),
      plan('b', 'Belém'),
      plan('c', null),
      plan('d', 'Sintra', false),
    ];
    const mocks = [
      {
        ...days,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              assistantEnabled: true,
              getAround: 'WALK_TRANSIT' as const,
              days: [{ ...day, activities: plans }],
              unplannedActivities: [],
            },
          } satisfies ItineraryDaysQuery,
        },
      },
      {
        ...emptyAgenda,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              agenda: plans.map((p) => ({
                __typename: 'AgendaItem' as const,
                kind: 'ACTIVITY' as const,
                time: '11:00',
                title: p.title,
                subtitle: p.location,
                booking: null,
                activity: {
                  __typename: 'Activity' as const,
                  id: p.id,
                  durationMinutes: 90,
                  partOfDay: null,
                  place: null,
                  booking: null,
                },
              })),
            },
          } satisfies ItineraryAgendaQuery,
        },
      },
      tripDatesFit,
    ];
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    // only a trip with others asks who's joining
    const noa = {
      __typename: 'TripMember' as const,
      role: 'EDITOR' as const,
      user: { __typename: 'User' as const, id: 'user-2', name: 'Noa', email: 'noa@example.com' },
    };
    const context = { ...tripContext, trip: { ...trip, members: [...trip.members, noa] } };
    await renderScreen(<ItineraryScreen />, { inTrip: true, context, mocks });
    await fireEvent.press(
      await screen.findByLabelText(
        "Directions for the day, 2\u00a0stops\u00a0· leaves out \u2068Plan c\u2069 (no place)\u00a0· leaves out \u2068Plan d\u2069 (you're not joining), opens Google Maps",
      ),
    );
    expect(openURL).toHaveBeenLastCalledWith(
      'https://www.google.com/maps/dir/?api=1&origin=Alfama%2C%20Portugal&destination=Bel%C3%A9m%2C%20Portugal',
    );
    openURL.mockRestore();
  });

  test('the day check says what does not work over what the day holds, and opens the day plan', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    const issues = dayPlanMock([museumStop], {
      issues: [
        planIssue('A long day', false, museum.id),
        planIssue('Closed on Wednesday', true, museum.id),
      ],
    });
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: [...planned, issues] });
    // on its row too; advice waits until the plan is opened
    expect(await screen.findByText('Closed on Wednesday')).toBeTruthy();
    expect(screen.queryByText('A long day')).toBeNull();
    await fireEvent.press(
      screen.getByLabelText(
        'Day plan for Day 1 · Wed, May 1: Tile museum: Closed on Wednesday. 1 activity · 11:00–12:30',
      ),
    );
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/itinerary/day/[dayId]',
      params: { id: trip.id, dayId: day.id },
    });
    await fireEvent.press(screen.getByText('Tile museum'));
    expect(await screen.findByText('A long day')).toBeTruthy();
  });

  test('a day check that did not load says so, and can be tried again', async () => {
    const failed = failing(MobileDayPlanDocument, { id: trip.id, dayId: day.id });
    const works = dayPlanMock([museumStop]);
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [...planned, { ...failed, maxUsageCount: 1 }, works],
    });
    expect(await screen.findByText("We couldn't check this day's plan.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText(/^1\sactivity/)).toBeTruthy();
  });

  test('a plan with no room in its part of the day goes straight to another time', async () => {
    const rough = { startTime: null, partOfDay: 'AFTERNOON' as const };
    const walk = { ...museum, ...rough };
    const mocks = [
      {
        ...days,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              assistantEnabled: true,
              getAround: 'WALK_TRANSIT' as const,
              days: [{ ...day, activities: [walk] }],
              unplannedActivities: [],
            },
          } satisfies ItineraryDaysQuery,
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
      {
        ...emptyAgenda,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              agenda: [
                {
                  __typename: 'AgendaItem' as const,
                  kind: 'ACTIVITY' as const,
                  time: null,
                  title: walk.title,
                  subtitle: walk.location,
                  booking: null,
                  activity: {
                    __typename: 'Activity' as const,
                    id: walk.id,
                    durationMinutes: walk.durationMinutes,
                    partOfDay: walk.partOfDay,
                    place: null,
                    booking: null,
                  },
                },
              ],
            },
          } satisfies ItineraryAgendaQuery,
        },
        maxUsageCount: Number.POSITIVE_INFINITY,
      },
      tripDatesFit,
      placesOff,
      dayPlanMock([{ ...museumStop, activity: { ...museumStop.activity, ...rough } }], {
        issues: [planIssue('No room left for it in the afternoon', true, walk.id)],
      }),
    ];
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks });
    await screen.findByText(/^Tile museum: No room left/);
    await fireEvent.press(screen.getByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Change time'));
    // the time list is already up, over the form
    expect(await screen.findByText('Until midnight')).toBeTruthy();
    expect(screen.getByText('12:00')).toBeTruthy();
  });

  test('a plan opens to its details, and Edit starts from what it has', async () => {
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
    await fireEvent.press(await screen.findByText('Tile museum'));
    expect(await screen.findByText('museum.example.com/tickets')).toBeTruthy();
    expect(screen.getByText('1 h 30 min')).toBeTruthy();
    expect(screen.getByText('Free')).toBeTruthy();

    await fireEvent.press(screen.getByText('Edit'));
    expect((await screen.findByLabelText('Notes')).props.value).toBe('Bring the student cards.');
    await fireEvent.changeText(screen.getByLabelText('What'), 'Tile museum, early');
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(await screen.findByText('Discard what you typed?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep editing'));
    expect(screen.getByLabelText('What').props.value).toBe('Tile museum, early');
  });

  test('Remove takes the plan off and offers Undo', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [
        ...planned,
        {
          request: { query: RemovePlanDocument, variables: { activityId: museum.id } },
          result: { data: { __typename: 'Mutation', removeActivity: true } },
        },
      ],
    });
    await fireEvent.press(await screen.findByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Remove'));
    expect(await screen.findByText('Tile museum removed.')).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
  });

  describe('backups', () => {
    afterEach(async () => {
      await cleanup(); // closing keeps the ideas, so forget them after it
      forgetIdeas();
    });

    const { backups: _none, replacedBooking: _no, ...fields } = museum;
    const cinema = {
      ...fields,
      id: 'backup-1',
      title: 'Old cinema',
      description: null,
      link: null,
      location: 'Alvalade',
      startTime: null,
      costPerPerson: '9.00',
      suggestedByAi: false,
      openWhenAdded: false,
    };
    const withPlan = (plan: MobilePlanFragment) => [
      {
        ...planned[0]!,
        result: {
          data: {
            __typename: 'Query',
            trip: {
              __typename: 'Trip',
              id: trip.id,
              assistantEnabled: true,
              getAround: 'WALK_TRANSIT' as const,
              days: [{ ...day, activities: [plan] }],
              unplannedActivities: [],
            },
          } satisfies ItineraryDaysQuery,
        },
      },
      ...planned.slice(1),
    ];
    const withBackup = withPlan({ ...museum, backups: [cinema] });
    const switchTo = (id: string) => ({
      request: { query: SwitchPlanDocument, variables: { activityId: id } },
      result: {
        data: {
          __typename: 'Mutation' as const,
          switchToBackup: { __typename: 'Activity' as const, id },
        },
      },
    });

    const doItInstead = async () => {
      await fireEvent.press(await screen.findByLabelText('Backup: Old cinema'));
      const instead = await screen.findByLabelText('Do this instead: Old cinema');
      // the second tap of a double tap does nothing, wherever it lands
      await fireEvent.press(instead);
      expect(screen.queryByLabelText('Switching…: Old cinema')).toBeNull();
      const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
      await fireEvent.press(instead);
      later.mockRestore();
    };

    test('the row has the backup beside the plan; doing it instead can be undone', async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [...withBackup, switchTo('backup-1'), switchTo(museum.id)],
      });
      // its price is on the row, as on a backup
      expect(await screen.findByText(/Free$/)).toBeTruthy();
      // off screen until then, for screen readers too
      await doItInstead();
      expect(await screen.findByText('Old cinema is now the plan.')).toBeTruthy();
      await fireEvent.press(screen.getByText('Undo'));
      expect(await screen.findByText('Tile museum is now the plan.')).toBeTruthy();
    });

    test("what's done instead of a booked plan leads to that booking", async () => {
      const replacedBooking = {
        __typename: 'Booking' as const,
        id: 'booking-9',
        title: 'Fado night',
        confirmationCode: 'FD-20491',
      };
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: withPlan({ ...museum, replacedBooking }),
      });
      await fireEvent.press(await screen.findByText('Fado night is still booked · FD-20491'));
      const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/bookings/[bookingId]',
        params: { id: trip.id, bookingId: 'booking-9' },
      });
    });

    test('in a group, a switch says that it is for everyone', async () => {
      const noa = {
        ...trip.members[0]!,
        user: { ...trip.members[0]!.user, id: 'user-2', name: 'Noa' },
      };
      const context = { ...tripContext, trip: { ...trip, members: [...trip.members, noa] } };
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        context,
        mocks: [...withBackup, switchTo('backup-1')],
      });
      await doItInstead();
      expect(await screen.findByText('Old cinema is now the plan for everyone.')).toBeTruthy();
    });

    test('a new plan at a taken hour can be added as a backup', async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          {
            request: {
              query: AddPlanDocument,
              variables: ({ input }: { input: Record<string, unknown> }) =>
                input.backupFor === museum.id && !('startTime' in input),
            },
            result: {
              data: {
                __typename: 'Mutation' as const,
                proposeActivity: { __typename: 'Activity' as const, id: 'backup-1' },
              },
            },
          },
        ],
      });
      await fireEvent.press(await screen.findByLabelText('Add plan'));
      await fireEvent.changeText(await screen.findByLabelText('What'), 'Old cinema');
      expect(screen.queryByText('Add this as a backup')).toBeNull();
      await fireEvent.press(screen.getByLabelText(/^Time/));
      await fireEvent.press(await screen.findByText('11:15'));
      expect(
        await screen.findByText('Already planned around then: Tile museum, 11:00.'),
      ).toBeTruthy();
      await fireEvent.press(screen.getByRole('switch', { name: 'Add this as a backup' }));
      // its time is the plan's from then on, and another one drops the choice
      expect(screen.getByLabelText(/^Time.*11:00/)).toBeTruthy();
      await fireEvent.press(screen.getByLabelText(/^Time/));
      await fireEvent.press(await screen.findByText('10:30'));
      expect(screen.getByLabelText(/^Time.*10:30/)).toBeTruthy();
      expect(screen.queryByText('Add backup')).toBeNull();
      await fireEvent.press(screen.getByRole('switch', { name: 'Add this as a backup' }));
      await fireEvent.press(screen.getByText('Add backup'));
      expect(await screen.findByText('Old cinema is now a backup.')).toBeTruthy();
    });

    test("a plan that has all its backups says why it can't take this one", async () => {
      const { result, ...rest } = withBackup[0]! as (typeof withBackup)[0] & {
        result: { data: ItineraryDaysQuery };
      };
      const full = structuredClone(result);
      full.data.trip!.days[0]!.activities[0]!.backups = [1, 2, 3, 4, 5].map((n) => ({
        ...cinema,
        id: `backup-${n}`,
      }));
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [{ ...rest, result: full }, ...withBackup.slice(1)],
      });
      await fireEvent.press(await screen.findByLabelText('Add plan'));
      await fireEvent.press(await screen.findByLabelText(/^Time/));
      await fireEvent.press(await screen.findByText('11:15'));
      expect(
        await screen.findByText('Tile museum is planned around then, and already has 5 backups.'),
      ).toBeTruthy();
      expect(screen.queryByText('Add this as a backup')).toBeNull();
    });

    test.each([
      ['the server', new Error('500'), "Couldn't switch plans. Please try again."],
      [
        'the connection',
        networkError,
        "Couldn't reach Ogdan. Check your connection and try again.",
      ],
    ])('a switch that fails because of %s says so', async (_why, error, words) => {
      const failed = failing(SwitchPlanDocument, { activityId: 'backup-1' });
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [...withBackup, { ...failed, error }],
      });
      // off screen until then, for screen readers too
      await doItInstead();
      expect(await screen.findByText(words)).toBeTruthy();
    });

    test('done from the day plan, it leads back to the day plan', async () => {
      const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
      linkParams.mockReturnValue({
        id: trip.id,
        activity: museum.id,
        at: 'backups',
        from: 'plan',
      });
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [...withBackup, switchTo('backup-1')],
      });
      const [instead] = await screen.findAllByLabelText('Do this instead: Old cinema');
      linkParams.mockReturnValue({ id: trip.id });
      const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
      await fireEvent.press(instead!);
      later.mockRestore();
      await waitFor(() =>
        expect(ExpoRouter.router.push).toHaveBeenLastCalledWith({
          pathname: '/trips/[id]/itinerary/day/[dayId]',
          params: { id: trip.id, dayId: 'day-1' },
        }),
      );
    });

    test('an opened backup has its plan’s time, and what it is for', async () => {
      await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: withBackup });
      await fireEvent.press(await screen.findByLabelText('Backup: Old cinema'));
      await fireEvent.press(await screen.findByText('Old cinema'));
      expect(await screen.findByText('A backup, in case Tile museum can’t happen.')).toBeTruthy();
      expect(screen.getByText(/· 11:00/)).toBeTruthy();
      // a backup has no backups, and nobody says they're in
      expect(screen.queryByText('Add a backup')).toBeNull();
      expect(screen.queryByText("I'm in")).toBeNull();
      await fireEvent.press(screen.getByText('Edit'));
      expect(await screen.findByText(/^Same time as Tile museum: .*11:00\.$/)).toBeTruthy();
      expect(screen.queryByText('Time')).toBeNull();
    });

    test("a plan takes one of the group's ideas as its backup", async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          {
            request: { query: PlanBackupIdeasDocument, variables: { id: trip.id } },
            result: {
              data: {
                __typename: 'Query' as const,
                trip: {
                  __typename: 'Trip' as const,
                  id: trip.id,
                  voteThreshold: 3,
                  proposals: [
                    {
                      __typename: 'Activity' as const,
                      voteCount: 2,
                      id: 'idea-1',
                      title: 'Surf lesson',
                      location: null,
                      costPerPerson: null,
                    },
                  ],
                },
              },
            },
          },
          {
            request: {
              query: SetPlanBackupDocument,
              variables: { activityId: 'idea-1', planId: museum.id },
            },
            result: {
              data: {
                __typename: 'Mutation' as const,
                setBackupFor: { __typename: 'Activity' as const, id: 'idea-1' },
              },
            },
          },
        ],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText(/^Pick from the group/));
      expect(await screen.findByText('2 of 3 votes')).toBeTruthy();
      await fireEvent.press(await screen.findByText('Surf lesson'));
      expect(await screen.findByText('Surf lesson is now a backup.')).toBeTruthy();
    });

    const idea = (title: string) => ({
      __typename: 'SuggestedBackup' as const,
      title,
      why: `${title} is indoors.`,
      location: 'Chiado',
      durationMinutes: 60,
      onePlace: title === 'Fado',
      place:
        title === 'Fado'
          ? {
              __typename: 'SuggestedPlace' as const,
              googlePlaceId: 'place-fado',
              openThen: true,
              metresAway: 6_200,
            }
          : null,
    });
    const ANYTHING = { kinds: [] as string[], note: null as string | null };
    const suggesting = (besides: string[], titles: string[], wishes = ANYTHING) => ({
      request: {
        query: SuggestPlanBackupsDocument,
        variables: { planId: museum.id, besides, wishes },
      },
      result: {
        data: { __typename: 'Mutation' as const, suggestBackups: titles.map(idea) },
      },
    });

    test('the AI suggests backups, and the ones ticked are added together', async () => {
      const backups = ['Fado', 'Tile workshop'].map((title) => ({
        title,
        description: `${title} is indoors.`,
        location: 'Chiado',
        durationMinutes: 60,
        googlePlaceId: title === 'Fado' ? 'place-fado' : null,
        openThen: title === 'Fado' ? true : null,
      }));
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          suggesting([], ['Fado', 'Bookshop']),
          suggesting(['Fado', 'Bookshop'], ['Tile workshop']),
          {
            request: {
              query: AddPlanBackupsDocument,
              variables: { planId: museum.id, backups },
            },
            result: {
              data: {
                __typename: 'Mutation' as const,
                addSuggestedBackups: backups.map(({ title }) => ({
                  __typename: 'Activity' as const,
                  id: title,
                  title,
                })),
              },
            },
          },
        ],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      await fireEvent.press(await screen.findByText('Suggest activities'));
      await fireEvent.press(await screen.findByText('Fado'));
      expect(screen.getByText('Chiado · about 1 h')).toBeTruthy();
      expect(screen.getByText('Chiado · about 6 km from the plan · about 1 h')).toBeTruthy();
      expect(screen.getByText('Open at 11:00 on Google Maps')).toBeTruthy();
      expect(screen.getByText('No set place')).toBeTruthy();
      expect(screen.getByText('Add 1 backup')).toBeTruthy();
      await fireEvent.press(screen.getByText('Suggest others'));
      await fireEvent.press(await screen.findByText('Tile workshop'));
      await fireEvent.press(screen.getByText('Add 2 backups'));
      // in the sheet, which covers the rest of the app
      await screen.findByText('2 backups added for Tile museum.');
      expect(
        within(screen.getByTestId('sheet')).getByText('2 backups added for Tile museum.'),
      ).toBeTruthy();
    });

    test('suggestions that fail offer another try', async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          dayPlanMock([museumStop]),
          failing(SuggestPlanBackupsDocument, {
            planId: museum.id,
            besides: [],
            wishes: ANYTHING,
          }),
          suggesting([], ['Fado']),
        ],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      await fireEvent.press(await screen.findByText('Suggest activities'));
      await fireEvent.press(await screen.findByText('Try again'));
      expect(await screen.findByText('Fado')).toBeTruthy();
    });

    test('the ideas stay when the list is closed, and one can be looked up', async () => {
      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [...planned, suggesting([], ['Fado', 'Bookshop'])],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      expect(await screen.findByText('11:00, instead of Tile museum')).toBeTruthy();
      await fireEvent.press(screen.getByText('Suggest activities'));
      await fireEvent.press(await screen.findByLabelText('Look it up: Fado'));
      expect(openURL.mock.calls[0]![0]).toMatch(/query=Fado%2C\+Chiado.*query_place_id=place-fado/);
      await fireEvent.press(screen.getByText('Fado'));
      await fireEvent.press(screen.getByLabelText('Close'));
      // no second answer is ready: asking again would fail
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      expect(await screen.findByText('Add 1 backup')).toBeTruthy();
    });

    test('they say what they feel like first, and can change it', async () => {
      const food = { kinds: ['FOOD'], note: 'cheap' };
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          suggesting([], ['Fado', 'Bookshop'], food),
          suggesting(['Bookshop'], ['Tile workshop'], {
            ...food,
            kinds: ['FOOD', 'ACTIVE'],
          }),
        ],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      await fireEvent.press(await screen.findByText('Food & drink'));
      await fireEvent.changeText(screen.getByLabelText('Anything else? (optional)'), 'cheap');
      await fireEvent.press(screen.getByText('Suggest activities'));
      await fireEvent.press(await screen.findByText('Bookshop'));
      expect(screen.getByText('Looking for: Food & drink, cheap')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Change what to look for'));
      await fireEvent.press(screen.getByText('Something active'));
      await fireEvent.press(screen.getByText('Suggest activities'));
      expect(await screen.findByText('Tile workshop')).toBeTruthy();
      // what was ticked stays, the rest makes room
      expect(screen.getByText('Bookshop')).toBeTruthy();
      expect(screen.queryByText('Fado')).toBeNull();
    });

    const failure = (reason: string, wishes = ANYTHING) => ({
      request: suggesting([], [], wishes).request,
      result: {
        errors: [
          new GraphQLError(`Says ${reason}.`, {
            extensions: {
              code: reason === 'RATE_LIMITED' ? reason : 'BAD_USER_INPUT',
              reason,
            },
          }),
        ],
      },
    });
    const inSheet = () => within(screen.getByTestId('sheet'));
    const openForm = async (mocks: unknown[]) => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [...planned, ...mocks] as never,
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText('Suggest an activity'));
    };

    test('when nothing fits it leads back to the form, and at the limit to writing one', async () => {
      await openForm([
        failure('NOTHING_FITS'),
        failure('RATE_LIMITED', { ...ANYTHING, kinds: ['FOOD'] }),
      ]);
      await fireEvent.press(await screen.findByText('Suggest activities'));
      expect(await screen.findByText('Says NOTHING_FITS.')).toBeTruthy();
      expect(inSheet().queryByText('Try again')).toBeNull();
      await fireEvent.press(screen.getByText('Change what to look for'));
      await fireEvent.press(screen.getByText('Food & drink'));
      await fireEvent.press(screen.getByText('Suggest activities'));
      expect(await screen.findByText('Says RATE_LIMITED.')).toBeTruthy();
      await fireEvent.press(screen.getByText('Write my own'));
      expect(await screen.findByText('Add backup')).toBeTruthy();
    });

    test('a change that fails says what for, and tries that again', async () => {
      const food = { ...ANYTHING, kinds: ['FOOD'] };
      await openForm([
        suggesting([], ['Fado']),
        failure('BAD_USER_INPUT', food),
        suggesting([], ['Bookshop'], food),
      ]);
      await fireEvent.press(await screen.findByText('Suggest activities'));
      await screen.findByText('Fado');
      // nothing changed: back to them, without another question
      await fireEvent.press(screen.getByLabelText('Change what to look for'));
      expect(screen.getByText('New ideas replace the ones you didn’t tick.')).toBeTruthy();
      await fireEvent.press(screen.getByText('Suggest activities'));
      expect(screen.getByText('Fado')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Change what to look for'));
      await fireEvent.press(screen.getByText('Food & drink'));
      await fireEvent.press(screen.getByText('Suggest activities'));
      expect(await screen.findByText('For your new search: Says BAD_USER_INPUT.')).toBeTruthy();
      await fireEvent.press(inSheet().getByText('Try again'));
      expect(await screen.findByText('Bookshop')).toBeTruthy();
      expect(screen.queryByText('Fado')).toBeNull();
    });

    test('a failure while it was closed is said when it’s opened again', async () => {
      await openForm([{ ...failure('BAD_USER_INPUT'), delay: 30 }]);
      await fireEvent.press(await screen.findByText('Suggest activities'));
      await fireEvent.press(screen.getByLabelText('Close'));
      await act(() => new Promise((done) => setTimeout(done, 60)));
      // it's told in a toast, which leads back to why
      expect(await screen.findByText('No backup ideas for Tile museum yet.')).toBeTruthy();
      await fireEvent.press(screen.getByText('See why'));
      expect(ExpoRouter.router.dismissTo).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/itinerary',
        params: { id: trip.id, suggest: museum.id },
      });
      await fireEvent.press(await screen.findByText('Suggest an activity'));
      expect(await screen.findByText('Says BAD_USER_INPUT.')).toBeTruthy();
    });

    test('closing ideas opened from the day plan goes straight back there', async () => {
      const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
      linkParams.mockReturnValue({ id: trip.id, suggest: museum.id, from: 'plan' });
      try {
        await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
        expect(await screen.findByText('What do you feel like?')).toBeTruthy();
        await fireEvent.press(screen.getByLabelText('Close'));
        expect(ExpoRouter.router.push).toHaveBeenLastCalledWith({
          pathname: '/trips/[id]/itinerary/day/[dayId]',
          params: { id: trip.id, dayId: 'day-1' },
        });
        expect(screen.queryByTestId('sheet')).toBeNull();
      } finally {
        linkParams.mockReturnValue({ id: trip.id });
      }
    });

    test('adding ideas opened from the day plan goes back there too', async () => {
      const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
      linkParams.mockReturnValue({ id: trip.id, suggest: museum.id, from: 'plan' });
      const { title, why, location, durationMinutes } = idea('Bookshop');
      try {
        await renderScreen(<ItineraryScreen />, {
          inTrip: true,
          mocks: [
            ...planned,
            suggesting([], ['Bookshop']),
            {
              request: {
                query: AddPlanBackupsDocument,
                variables: {
                  planId: museum.id,
                  backups: [
                    {
                      title,
                      description: why,
                      location,
                      durationMinutes,
                      googlePlaceId: null,
                      openThen: null,
                    },
                  ],
                },
              },
              result: {
                data: {
                  __typename: 'Mutation' as const,
                  addSuggestedBackups: [{ __typename: 'Activity' as const, id: 'b1', title }],
                },
              },
            },
          ],
        });
        await fireEvent.press(await screen.findByText('Suggest activities'));
        await fireEvent.press(await screen.findByText('Bookshop'));
        await fireEvent.press(screen.getByText('Add 1 backup'));
        await waitFor(() =>
          expect(ExpoRouter.router.push).toHaveBeenLastCalledWith({
            pathname: '/trips/[id]/itinerary/day/[dayId]',
            params: { id: trip.id, dayId: 'day-1' },
          }),
        );
        await waitFor(() => expect(screen.queryByTestId('sheet')).toBeNull());
      } finally {
        linkParams.mockReturnValue({ id: trip.id });
      }
    });

    test('with no questions left it leads to writing one', async () => {
      const status = jest
        .spyOn(assistant, 'fetchStatus')
        .mockResolvedValue({ enabled: true, semantic: true, remaining: 0, limit: 30 });
      await openForm([]);
      expect(await screen.findByText(/^No AI questions left today/)).toBeTruthy();
      expect(screen.queryByText('Suggest activities')).toBeNull();
      await fireEvent.press(screen.getByText('Write my own'));
      expect(await screen.findByText('Add backup')).toBeTruthy();
      status.mockRestore();
    });

    test('a backup Google Maps had open says its hours were checked', async () => {
      const checked = { ...cinema, suggestedByAi: true, openWhenAdded: true };
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: withPlan({ ...museum, backups: [checked] }),
      });
      await fireEvent.press(await screen.findByLabelText('Backup: Old cinema'));
      await fireEvent.press(await screen.findByLabelText(/AI idea, hours checked$/));
      expect(await screen.findByText(/Google Maps had it open at this time/)).toBeTruthy();
    });

    test('a backup the AI suggested says so', async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: withPlan({ ...museum, backups: [{ ...cinema, suggestedByAi: true }] }),
      });
      await fireEvent.press(await screen.findByLabelText('Backup: Old cinema'));
      await fireEvent.press(await screen.findByLabelText(/Old cinema.*AI idea$/));
      expect(await screen.findByText(/^The AI suggested this/)).toBeTruthy();
    });

    test('a server without the AI offers no suggestions', async () => {
      const [days, ...rest] = planned as unknown as { result: { data: ItineraryDaysQuery } }[];
      const { trip: withAi, ...data } = days!.result.data;
      const off = {
        ...days,
        result: { data: { ...data, trip: { ...withAi!, assistantEnabled: false } } },
      };
      await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: [off, ...rest] as never });
      await fireEvent.press(await screen.findByText('Tile museum'));
      expect(await screen.findByText('Add a backup')).toBeTruthy();
      expect(screen.queryByText('Suggest an activity')).toBeNull();
    });

    test('ideas that fail to load offer another try', async () => {
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: [
          ...planned,
          dayPlanMock([museumStop]),
          failing(PlanBackupIdeasDocument, { id: trip.id }),
        ],
      });
      await fireEvent.press(await screen.findByText('Tile museum'));
      await fireEvent.press(await screen.findByText(/^Pick from the group/));
      expect(await screen.findByText("We couldn't load the ideas.")).toBeTruthy();
      expect(screen.getByText('Try again')).toBeTruthy();
    });

    test('a backup that was booked says so', async () => {
      const booking = {
        __typename: 'Booking' as const,
        id: 'booking-9',
        type: 'EVENT' as const,
        confirmationCode: 'FD-20491',
        location: null,
        address: null,
        startLocal: null,
        endLocal: null,
        segments: [],
        place: null,
      };
      await renderScreen(<ItineraryScreen />, {
        inTrip: true,
        mocks: withPlan({ ...museum, backups: [{ ...cinema, booking }] }),
      });
      await fireEvent.press(await screen.findByLabelText('Backup: Old cinema'));
      await fireEvent.press(await screen.findByLabelText(/Old cinema.*Booked · FD-20491$/));
      expect(await screen.findByLabelText('Booked · FD-20491')).toBeTruthy();
    });

    test('viewers can look at a backup but not switch to it', async () => {
      await renderScreen(
        <BackupSwipe title="Tile museum" backups={[cinema]} onOpen={() => {}} switching={null}>
          {null}
        </BackupSwipe>,
        { inTrip: true },
      );
      // the line under the row walks through them, for who can't swipe
      await fireEvent.press(await screen.findByText('Backup: Old cinema'));
      expect(await screen.findByText('Old cinema')).toBeTruthy();
      expect(screen.queryByText('Do this instead')).toBeNull();
      expect(await screen.findByText('Back to the plan')).toBeTruthy();
    });
  });

  test("today's link to the day plan says what is wrong with the day", async () => {
    jest.useFakeTimers({ now: new Date('2030-05-01T08:00:00Z'), advanceTimers: true });
    try {
      const clash = dayPlanMock([museumStop], {
        issues: [planIssue('Closes at 13:00', true, museumStop.activity.id)],
      });
      await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: [...planned, clash] });
      expect(await screen.findByLabelText('Day plan. Tile museum: Closes at 13:00')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test("today's heading opens the day plan, whose row is below the plans", async () => {
    jest.useFakeTimers({ now: new Date('2030-05-01T08:00:00Z'), advanceTimers: true });
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    try {
      await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
      await fireEvent.press(await screen.findByTestId('today-day-plan'));
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: '/trips/[id]/itinerary/day/[dayId]',
        params: { id: trip.id, dayId: day.id },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test("today's finished plans are folded until asked for", async () => {
    jest.useFakeTimers({ now: new Date('2030-05-01T18:00:00Z'), advanceTimers: true });
    try {
      await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
      await fireEvent.press(await screen.findByText('1 done earlier'));
      expect(await screen.findByText('Tile museum')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test('Edit can take a plan off its day: the day list ends with Unplanned', async () => {
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
    await fireEvent.press(await screen.findByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(await screen.findByLabelText(/^Day: /));
    await fireEvent.press(await screen.findByText('Unplanned, no day yet'));
    expect(await screen.findByLabelText(/^Day: Unplanned, no day yet/)).toBeTruthy();
  });

  test('another day in the ribbon shows that day', async () => {
    const second = { ...day, id: 'day-2', date: '2030-05-02', position: 1 };
    const trip2 = { ...days.result.data.trip, days: [day, second] };
    const twoDays = { ...days, result: { data: { ...days.result.data, trip: trip2 } } };
    const secondAgenda = {
      ...placedAgenda,
      request: { query: ItineraryAgendaDocument, variables: { id: trip.id, dayId: 'day-2' } },
    };
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [twoDays, emptyAgenda, secondAgenda, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Day 2/));
    expect(await screen.findByText('Pena Palace')).toBeTruthy();
  });

  test("Who's joining: an answer shows at once, and My plans leaves out what the viewer is out of", async () => {
    const user = (id: string, name: string) => ({ __typename: 'User' as const, id, name });
    const maya = user('user-1', 'Maya Cohen');
    const noa = user('user-2', 'Noa');
    const context = {
      ...tripContext,
      trip: {
        ...trip,
        members: [
          ...trip.members,
          {
            __typename: 'TripMember' as const,
            role: 'EDITOR' as const,
            user: { ...noa, email: 'noa@example.com' },
          },
        ],
      },
    };
    const [daysMock, ...rest] = planned;
    const withNoa = {
      ...daysMock!,
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            assistantEnabled: true,
            getAround: 'WALK_TRANSIT' as const,
            days: [{ ...day, activities: [{ ...museum, joining: [noa] }] }],
            unplannedActivities: [],
          },
        } satisfies ItineraryDaysQuery,
      },
    };
    const saysOut = {
      request: { query: SetJoiningDocument, variables: { activityId: museum.id, joining: false } },
      result: {
        data: {
          __typename: 'Mutation' as const,
          setJoining: {
            __typename: 'Activity' as const,
            id: museum.id,
            joining: [noa],
            notJoining: [maya],
            viewerJoining: false,
          },
        },
      },
    };
    const view = await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [withNoa, ...rest, saysOut],
    });
    expect(await screen.findByLabelText(/Tile museum.*You in\?.*Joining: Noa/)).toBeTruthy();
    // the filter is there before anyone says no
    expect(screen.getByText('My plans')).toBeTruthy();

    await fireEvent.press(screen.getByText('Tile museum'));
    expect(await screen.findByText('No answer yet · 1')).toBeTruthy();
    await fireEvent.press(screen.getByText("I'm out"));
    expect(await screen.findByText('Not joining · 1')).toBeTruthy();
    expect(screen.queryByText('No answer yet · 1')).toBeNull();
    // a second press to be sure doesn't lose it
    await fireEvent.press(screen.getByText("I'm out"));
    expect(screen.getByText('Not joining · 1')).toBeTruthy();
    expect(screen.getByText('Clear my answer')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close'));

    expect(await screen.findByText("You're out")).toBeTruthy();
    expect(screen.queryByText('You in?')).toBeNull();
    await fireEvent.press(screen.getByText('My plans'));
    expect(await screen.findByText("1 hidden: you're not joining")).toBeTruthy();
    expect(screen.queryByText('Tile museum')).toBeNull();

    // A ?mine=1 link turns it on, also when the screen is already open.
    await fireEvent.press(screen.getByText('My plans'));
    expect(await screen.findByText('Tile museum')).toBeTruthy();
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockReturnValue({ id: trip.id, mine: '1' });
    await view.rerender(<ItineraryScreen />);
    expect(await screen.findByText("1 hidden: you're not joining")).toBeTruthy();
    linkParams.mockReturnValue({ id: trip.id });
  });

  test('Edit offers the parts of the day above the times', async () => {
    await renderScreen(<ItineraryScreen />, { inTrip: true, mocks: planned });
    await fireEvent.press(await screen.findByText('Tile museum'));
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(await screen.findByLabelText(/^Time.*11:00/));
    const choices = screen
      .getAllByRole('radio')
      .map((r) => within(r).getAllByText(/./)[0]!.props.children);
    expect(choices.slice(0, 5)).toEqual(['Any time', 'Morning', 'Afternoon', 'Evening', '00:00']);
    expect(screen.getByText('Until 18:00')).toBeTruthy();
    await fireEvent.press(screen.getByText('Evening'));
    expect(await screen.findByLabelText(/^Time.*Evening/)).toBeTruthy();
  });

  test('Add says what is missing or wrong next to the field', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      mocks: [days, emptyAgenda, tripDatesFit, placesOff],
    });
    await fireEvent.press(await screen.findByText('Add a plan'));
    await fireEvent.changeText(await screen.findByLabelText('Cost pp (€)'), 'about 20');
    expect(await screen.findByText('Enter the cost as a number, like 12 or 12.50.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add to itinerary'));
    expect(await screen.findByText('Say what the plan is.')).toBeTruthy();
  });
});

describe('AgendaRow', () => {
  const lunch = { time: '13:00', title: 'Lunch in Sintra village', subtitle: 'Sintra' };

  test('a plan for the part of the day that is on says until when, not Now', async () => {
    const item = { title: 'Ribeira market', activity: { partOfDay: 'AFTERNOON' as const } };
    await renderScreen(<AgendaRow item={item} state="during" />, { inTrip: true });
    expect(screen.getByText('Until 18:00')).toBeTruthy();
    expect(screen.queryByText('Now')).toBeNull();
    expect(screen.getByLabelText(/^Afternoon, Until 18:00, Plan: Ribeira market/)).toBeTruthy();
  });

  test("what's on now without the viewer is one line that still opens", async () => {
    const onOpen = jest.fn();
    await renderScreen(<AgendaRow item={lunch} state="now" out end="15:00" onOpen={onOpen} />, {
      inTrip: true,
    });
    await fireEvent.press(
      await screen.findByText('Now, without you until 15:00: Lunch in Sintra village'),
    );
    expect(onOpen).toHaveBeenCalled();
    expect(screen.queryByText('Sintra')).toBeNull();
    expect(screen.getByLabelText(/Lunch in Sintra village, Sintra\. You're out$/)).toBeTruthy();
  });

  test('a plan for the evening says so in place of a time', async () => {
    const fado = { title: 'Fado night', activity: { partOfDay: 'EVENING' as const } };
    await renderScreen(<AgendaRow item={fado} onOpen={jest.fn()} />, { inTrip: true });
    expect(await screen.findByText('Evening')).toBeTruthy();
    expect(screen.getByLabelText('Evening, Plan: Fado night')).toBeTruthy();
  });

  test('keeps a booking code apart from its place, so it never breaks', () => {
    expect(splitCode('Bairro Alto · ref. FD-20491', 'FD-20491')).toEqual({
      place: 'Bairro Alto',
      code: 'ref. FD-20491',
    });
    expect(splitCode('ref. FD-1', 'FD-1')).toEqual({ place: null, code: 'ref. FD-1' });
    expect(splitCode('TP 1395 · arrives 00:25 local', 'K7Q2ZP').code).toBeNull();
    expect(splitCode('Sintra', null)).toEqual({ place: 'Sintra', code: null });
  });
});

describe('the forecast on each day', () => {
  const dateIn = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  /** A trip from yesterday to in 8 days: the forecast reaches a part of it. */
  const tripDays = {
    ...days,
    result: {
      data: {
        ...days.result.data,
        trip: {
          ...days.result.data.trip,
          days: [-1, 1, 8].map((n, i) => ({
            ...day,
            id: `day-${i + 1}`,
            date: dateIn(n),
            position: i,
          })),
        },
      } satisfies ItineraryDaysQuery,
    },
  };
  const context = {
    ...tripContext,
    trip: { ...trip, startDate: dateIn(-1), endDate: dateIn(8) },
  };
  const agendaOf = (dayId: string) => ({
    ...emptyAgenda,
    request: { ...emptyAgenda.request, variables: { id: trip.id, dayId } },
  });
  const request = { query: MobileTripForecastDocument, variables: { id: trip.id } };
  const forecast = {
    request,
    result: {
      data: {
        __typename: 'Query',
        trip: {
          __typename: 'Trip',
          id: trip.id,
          forecast: [
            {
              __typename: 'DayForecast',
              date: dateIn(1),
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
  };

  test('is in the trip ribbon and under the day, and a later day says when it comes', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        tripDays,
        agendaOf('day-1'),
        agendaOf('day-2'),
        agendaOf('day-3'),
        forecast,
        tripDatesFit,
      ],
    });
    expect(await screen.findByText('14°')).toBeTruthy();
    expect(screen.queryByText(/10–14°/)).toBeNull();
    await fireEvent.press(
      screen.getByRole('tab', { name: /^Day 2, .*Storms .?09:00–14:00.?, high 14°$/ }),
    );
    expect(await screen.findByText(/^Storms .?09:00–14:00/)).toBeTruthy();
    expect(screen.getByText(/10–14°/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /^Day 3/ }));
    expect(await screen.findByText(/^Forecast available on /)).toBeTruthy();
  });

  test('a storm over a plan takes the place of the check', async () => {
    const plan = dayPlanMock([museumStop]);
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        tripDays,
        agendaOf('day-1'),
        agendaOf('day-2'),
        { ...plan, request: { ...plan.request, variables: { id: trip.id, dayId: 'day-2' } } },
        forecast,
        tripDatesFit,
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: /^Day 2/ }));
    expect(await screen.findByText('Storms in Lisbon during Tile museum')).toBeTruthy();
  });

  test('the days to move a plan to say their weather, without those that are over', async () => {
    const { trip: all, ...rest } = tripDays.result.data;
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        {
          ...tripDays,
          result: {
            data: {
              ...rest,
              trip: { ...all, unplannedActivities: [museum] },
            } satisfies ItineraryDaysQuery,
          },
        },
        agendaOf('day-1'),
        forecast,
        tripDatesFit,
      ],
    });
    expect(await screen.findByText('14°')).toBeTruthy();
    await fireEvent.press(screen.getByText(museum.title));
    await fireEvent.press(await screen.findByLabelText(/^Move to another day/));
    expect(await screen.findByText(/^Storms .?09:00–14:00.? · 14°$/)).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  afterEach(() => {
    jest.mocked(ExpoRouter.useLocalSearchParams).mockReturnValue({ id: trip.id });
  });

  test('closing the backups that the day plan opened leads back to it', async () => {
    const link = { day: 'day-2', activity: museum.id, at: 'backups', from: 'plan' };
    const linkParams = jest.mocked(ExpoRouter.useLocalSearchParams);
    linkParams.mockReturnValue({ id: trip.id, ...link });
    const { trip: all, ...rest } = tripDays.result.data;
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        {
          ...tripDays,
          result: {
            data: {
              ...rest,
              trip: {
                ...all,
                days: all.days.map((d) => (d.id === 'day-2' ? { ...d, activities: [museum] } : d)),
              },
            } satisfies ItineraryDaysQuery,
          },
        },
        agendaOf('day-1'),
        agendaOf('day-2'),
        forecast,
        tripDatesFit,
      ],
    });
    await fireEvent.press(await screen.findByLabelText('Close'));
    expect(ExpoRouter.router.push).toHaveBeenLastCalledWith({
      pathname: '/trips/[id]/itinerary/day/[dayId]',
      params: { id: trip.id, dayId: 'day-2' },
    });
  });

  /** Day 2 holds the museum, at 09:00. */
  const withMuseum = () => {
    const { trip: all, ...rest } = tripDays.result.data;
    const plan = dayPlanMock([museumStop]);
    return [
      {
        ...tripDays,
        result: {
          data: {
            ...rest,
            trip: {
              ...all,
              days: all.days.map((d) => (d.id === 'day-2' ? { ...d, activities: [museum] } : d)),
            },
          } satisfies ItineraryDaysQuery,
        },
      },
      agendaOf('day-1'),
      agendaOf('day-2'),
      { ...plan, request: { ...plan.request, variables: { id: trip.id, dayId: 'day-2' } } },
      tripDatesFit,
    ];
  };

  test('a link to a plan opens it over its own day, with the ways out of its storm', async () => {
    jest
      .mocked(ExpoRouter.useLocalSearchParams)
      .mockReturnValue({ id: trip.id, activity: museum.id });
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [...withMuseum(), forecast],
    });
    await fireEvent.press(await screen.findByLabelText(`Move to another day: ${museum.title}`));
    expect(await screen.findByRole('radio', { name: /Unplanned/ })).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Close').at(-1)!);
    // no backup yet: the AI's ideas for one, or straight to adding one
    expect(screen.getByLabelText(`Suggest an activity: ${museum.title}`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(`Add a backup: ${museum.title}`));
    expect(await screen.findByText('Add backup')).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: /^Day 2/, selected: true, includeHiddenElements: true }),
    ).toBeTruthy();
  });

  test('a second link to the open plan closes the list the first one opened', async () => {
    const params = jest.mocked(ExpoRouter.useLocalSearchParams);
    params.mockReturnValue({ id: trip.id, activity: museum.id, at: 'move' });
    const view = await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [...withMuseum(), forecast],
    });
    expect(await screen.findByRole('radio', { name: /Unplanned/ })).toBeTruthy();
    // the screen clears a link once it's open
    params.mockReturnValue({ id: trip.id });
    await view.rerender(<ItineraryScreen />);
    expect(screen.getByRole('radio', { name: /Unplanned/ })).toBeTruthy();
    params.mockReturnValue({ id: trip.id, activity: museum.id, at: 'backups' });
    await view.rerender(<ItineraryScreen />);
    expect(screen.queryByRole('radio', { name: /Unplanned/ })).toBeNull();
    expect(screen.getByText('Backups')).toBeTruthy();
  });

  test('rain all day takes the place of the check too', async () => {
    const [storm] = forecast.result.data.trip!.forecast;
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        ...withMuseum(),
        {
          request,
          result: {
            data: {
              __typename: 'Query',
              trip: {
                __typename: 'Trip',
                id: trip.id,
                forecast: [{ ...storm!, condition: 'RAIN', from: null, until: null }],
              },
            } satisfies MobileTripForecastQuery,
          },
        },
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: /^Day 2/ }));
    expect(await screen.findByText(/^Rain · 1 activity/)).toBeTruthy();
  });

  test('a day says so when none could be had', async () => {
    await renderScreen(<ItineraryScreen />, {
      inTrip: true,
      context,
      mocks: [
        tripDays,
        agendaOf('day-1'),
        agendaOf('day-2'),
        failing(request.query, request.variables),
        tripDatesFit,
      ],
    });
    await fireEvent.press(await screen.findByRole('tab', { name: /^Day 2/ }));
    expect(await screen.findByText('No forecast available')).toBeTruthy();
    expect(screen.queryByText(/°/)).toBeNull();
  });
});
