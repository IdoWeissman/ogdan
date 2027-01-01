import type { DayPlan, Issue } from '../components/itinerary/dayPlan';
import { MobileDayPlanDocument } from '../components/itinerary/dayPlan';
import type { MobileDayPlanQuery } from '../gql/graphql';
import { trip } from './render';

export const planIssue = (
  message: string,
  blocking: boolean,
  activityId: string | null = null,
): Issue => ({ __typename: 'PlanIssue', kind: 'CLOSED', message, activityId, blocking });

export const dayPlan = (stops: DayPlan['stops'], rest: Partial<DayPlan> = {}): DayPlan => ({
  __typename: 'DayPlan',
  stops,
  issues: [],
  travelMinutes: 0,
  startTime: stops[0]?.start ?? null,
  endTime: stops.at(-1)?.end ?? null,
  backToStay: null,
  travelEstimated: true,
  freeFrom: null,
  freeUntil: null,
  ...rest,
});

/** The first day's plan, for any number of asks. */
export const dayPlanMock = (stops: DayPlan['stops'], rest?: Partial<DayPlan>) => ({
  request: { query: MobileDayPlanDocument, variables: { id: trip.id, dayId: 'day-1' } },
  result: {
    data: {
      __typename: 'Query',
      trip: {
        __typename: 'Trip',
        id: trip.id,
        pace: 'BALANCED',
        getAround: 'WALK_TRANSIT',
        day: { __typename: 'Day', id: 'day-1', plan: dayPlan(stops, rest) },
      },
    } satisfies MobileDayPlanQuery,
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});
