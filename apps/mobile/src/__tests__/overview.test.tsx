import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions } from 'react-native';
import OverviewScreen, {
  DayAgendaDocument,
  TripOverviewDocument,
  TripWeatherDocument,
} from '../../app/(app)/trips/[id]/overview';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import type {
  DayAgendaQuery,
  PrivateDocumentListQuery,
  TripOverviewQuery,
  TripWeatherQuery,
} from '../gql/graphql';
import { failing, renderScreen, trip, tripContext, tripDatesFit, pending } from './render';

const day = { __typename: 'Day' as const, id: 'day-1', date: '2030-05-01', position: 0 };

type OverviewBudget = NonNullable<TripOverviewQuery['trip']>['expenseSummary']['budget'];
const overviewWith = (budget: OverviewBudget, myBudget: OverviewBudget = null) => ({
  request: { query: TripOverviewDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        days: [day],
        upNext: null,
        reminders: [],
        expenseSummary: {
          __typename: 'ExpenseSummary',
          total: '0.00',
          viewerBalance: '0.00',
          viewerPaid: '0.00',
          expenseCount: 0,
          budget,
        },
        mySpending: { __typename: 'MySpending', budget: myBudget },
      },
    } satisfies TripOverviewQuery,
  },
});
const overview = overviewWith(null);

const weather = {
  request: { query: TripWeatherDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        weather: {
          __typename: 'TripWeather',
          date: '2030-05-01T00:00:00.000Z',
          temperature: 21,
          condition: 'RAIN',
          until: null,
          next: null,
          sunrise: '06:40',
          sunset: '20:30',
        },
      },
    } satisfies TripWeatherQuery,
  },
};

const emptyAgenda = {
  request: { query: DayAgendaDocument, variables: { id: trip.id, dayId: day.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, agenda: [] },
    } satisfies DayAgendaQuery,
  },
};

describe('Overview', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [pending(overview), emptyAgenda, weather, tripDatesFit],
    });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(3);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty day: says nothing is planned yet', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, weather, tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
  });

  test("what's next says it has backups, and opens the one there is", async () => {
    // on the trip's first day, in the morning
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-05-01T09:00:00Z'));
    const agenda = (backups: { __typename: 'Activity'; id: string; title: string }[]) => ({
      ...emptyAgenda,
      result: {
        data: {
          __typename: 'Query' as const,
          trip: {
            __typename: 'Trip' as const,
            id: trip.id,
            agenda: [
              {
                __typename: 'AgendaItem' as const,
                kind: 'ACTIVITY' as const,
                time: '15:00',
                title: 'Riverside walk',
                subtitle: null,
                booking: null,
                activity: {
                  __typename: 'Activity' as const,
                  id: 'walk',
                  viewerJoining: null,
                  durationMinutes: null,
                  backups,
                  partOfDay: null,
                  location: null,
                  place: null,
                  booking: null,
                },
              },
            ],
          },
        } satisfies DayAgendaQuery,
      },
    });
    const museum = { __typename: 'Activity' as const, id: 'museum', title: 'MAAT museum' };
    const open = jest.mocked(router.navigate);
    try {
      const shown = await renderScreen(<OverviewScreen />, {
        inTrip: true,
        mocks: [overview, agenda([museum]), weather, tripDatesFit],
      });
      await fireEvent.press(await screen.findByLabelText('Backup: MAAT museum'));
      expect(open).toHaveBeenLastCalledWith(
        `/trips/${trip.id}/itinerary?activity=museum&from=overview`,
      );
      await shown.unmount();
      await renderScreen(<OverviewScreen />, {
        inTrip: true,
        mocks: [overview, agenda([museum, { ...museum, id: 'b' }]), weather, tripDatesFit],
      });
      await fireEvent.press(await screen.findByLabelText('2 backups: Riverside walk'));
      expect(open).toHaveBeenLastCalledWith(
        `/trips/${trip.id}/itinerary?activity=walk&from=overview`,
      );
    } finally {
      now.mockRestore();
    }
  });

  test('scene: the forecast sits under the headline', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, weather, tripDatesFit],
    });
    expect(await screen.findByText('Wed, May 1: high 21° · Rain')).toBeTruthy();
    expect(screen.getByTestId('trip-scene', { includeHiddenElements: true })).toBeTruthy();
  });

  test('scene: without a forecast the drawing stays and the line is gone', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, failing(TripWeatherDocument, { id: trip.id }), tripDatesFit],
    });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    expect(screen.queryByText(/°/)).toBeNull();
    expect(screen.getByTestId('trip-scene', { includeHiddenElements: true })).toBeTruthy();
  });

  test('scene: a narrow phone shows the whole picture, smaller', async () => {
    const window = { width: 312, height: 640, scale: 2, fontScale: 1 };
    const dimensions = jest.spyOn(Dimensions, 'get').mockReturnValue(window);
    try {
      await renderScreen(<OverviewScreen />, {
        inTrip: true,
        mocks: [overview, emptyAgenda, failing(TripWeatherDocument, { id: trip.id }), tripDatesFit],
      });
      expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
      const scene = screen.getByTestId('trip-scene', { includeHiddenElements: true });
      const widths = scene
        .queryAll((node) => node.type === 'RNSVGSvgView' || node.type === 'RNSVGSvgViewAndroid')
        .map((svg) => Number(svg.props.bbWidth));
      expect(new Set(widths)).toEqual(new Set([312]));
    } finally {
      dimensions.mockRestore();
    }
  });

  test('insurance: who to call, during the trip only', async () => {
    const documents = {
      request: { query: PrivateDocumentListDocument, variables: { id: trip.id } },
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            privateDocuments: [
              {
                __typename: 'PrivateDocument',
                id: 'document-1',
                type: 'INSURANCE',
                title: null,
                isMine: false,
                isNew: false,
                issuer: 'Example Mutual',
                number: 'EM-1',
                phone: '+1 202 555 0178',
                validFrom: null,
                validUntil: null,
                notes: null,
                sharedWithAll: true,
                owner: { __typename: 'User', id: 'user-2', name: 'Maya' },
                sharedWith: [],
                files: [],
              },
            ],
          },
        } satisfies PrivateDocumentListQuery,
      },
    };
    const mocks = [overview, emptyAgenda, weather, tripDatesFit, documents];
    const shown = await renderScreen(<OverviewScreen />, {
      inTrip: true,
      context: { ...tripContext, trip: { ...trip, startDate: '2020-05-01' } },
      mocks,
    });
    expect(await screen.findByText('Example Mutual')).toBeTruthy();
    expect(screen.getByText('Shared by Maya')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Call +1 202 555 0178' })).toBeTruthy();
    await shown.unmount();

    await renderScreen(<OverviewScreen />, { inTrip: true, mocks });
    expect(await screen.findByText('Nothing planned for this day yet.')).toBeTruthy();
    expect(screen.queryByText('Example Mutual')).toBeNull();
  });

  test('insurance: says when the viewer’s own does not cover the trip', async () => {
    const own = (validUntil: string) => ({
      request: { query: PrivateDocumentListDocument, variables: { id: trip.id } },
      result: {
        data: {
          __typename: 'Query',
          trip: {
            __typename: 'Trip',
            id: trip.id,
            privateDocuments: [
              {
                __typename: 'PrivateDocument',
                id: 'document-1',
                type: 'INSURANCE',
                title: null,
                isMine: true,
                isNew: false,
                issuer: 'Example Mutual',
                number: 'EM-1',
                phone: '+1 202 555 0178',
                validFrom: null,
                validUntil,
                notes: null,
                sharedWithAll: false,
                owner: { __typename: 'User', id: 'user-1', name: 'Maya' },
                sharedWith: [],
                files: [],
              },
            ],
          },
        } satisfies PrivateDocumentListQuery,
      },
    });
    // Before the trip, a gap to fix.
    const shown = await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overview, emptyAgenda, tripDatesFit, own('2030-05-03')],
    });
    expect(await screen.findByText('Ends May 3, 2030, before the trip does')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Call/ })).toBeNull();
    await shown.unmount();

    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      context: { ...tripContext, trip: { ...trip, startDate: '2020-05-01' } },
      mocks: [overview, emptyAgenda, tripDatesFit, own('2020-05-03')],
    });
    expect(await screen.findByText('Expired May 3, 2020')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Call/ })).toBeNull();
  });

  test("insurance that can't load says so, never that there is none", async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      context: { ...tripContext, trip: { ...trip, startDate: '2020-05-01' } },
      mocks: [
        overview,
        emptyAgenda,
        weather,
        tripDatesFit,
        {
          request: { query: PrivateDocumentListDocument, variables: { id: trip.id } },
          error: new Error('offline'),
        },
      ],
    });
    expect(await screen.findByText("We couldn't load your insurance.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test("budget: today's share sits in the balance panel", async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [
        overviewWith({
          __typename: 'BudgetStatus',
          remaining: '900.00',
          perDay: '300.00',
          leftToday: '27.80',
        }),
        emptyAgenda,
        weather,
        tripDatesFit,
      ],
    });
    expect(await screen.findByText('Left today')).toBeTruthy();
    expect(screen.getByText('€27.80')).toBeTruthy();
  });

  test('personal budget: "Your budget" under the group\'s, or alone without one', async () => {
    const mine = {
      __typename: 'BudgetStatus' as const,
      remaining: '400.00',
      perDay: '130.00',
      leftToday: '16.20',
    };
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [overviewWith(null, mine), emptyAgenda, weather, tripDatesFit],
    });
    expect(await screen.findByText('Your budget')).toBeTruthy();
    expect(screen.getByText('€16.20 left today')).toBeTruthy();
    expect(screen.queryByText('Left today')).toBeNull();
  });

  test('personal budget: "Your budget" is gone once the trip has ended', async () => {
    const mine = {
      __typename: 'BudgetStatus' as const,
      // Overspent: the line would say "€30.00 over" were the trip still on.
      remaining: '-30.00',
      perDay: null,
      leftToday: null,
    };
    const ended = { ...trip, startDate: '2020-05-01', endDate: '2020-05-05' };
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      context: { ...tripContext, trip: ended },
      mocks: [overviewWith(null, mine), emptyAgenda, weather, tripDatesFit],
    });
    expect(await screen.findByText('That was 5 days in Lisbon')).toBeTruthy();
    expect(screen.queryByText('Your budget')).toBeNull();
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<OverviewScreen />, {
      inTrip: true,
      mocks: [failing(TripOverviewDocument, { id: trip.id }), weather, tripDatesFit],
    });
    expect(await screen.findByText("We couldn't load the trip overview.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});
