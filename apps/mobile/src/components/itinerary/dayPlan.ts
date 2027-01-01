import { graphql } from '../../gql';
import type { MobileDayPlanQuery } from '../../gql/graphql';

/**
 * A day as it works out (rules §2 · 03 Day plan). Loads after the day itself, as travel times and
 * opening hours take longer.
 */
export const MobileDayPlanDocument = graphql(`
  query MobileDayPlan($id: ID!, $dayId: ID!) {
    trip(id: $id) {
      id
      pace
      getAround
      day(id: $dayId) {
        id
        plan {
          ...MobileDayPlanFields
        }
      }
    }
  }

  fragment MobileDayPlanFields on DayPlan {
    stops {
      activity {
        id
        title
        startTime
        partOfDay
        durationMinutes
        booking {
          id
        }
        place {
          id
          googlePlaceId
          lat
          lng
        }
      }
      start
      end
      durationMinutes
      durationEstimated
      travel {
        ...MobileLeg
      }
    }
    issues {
      kind
      message
      activityId
      blocking
    }
    travelMinutes
    startTime
    endTime
    backToStay {
      ...MobileLeg
    }
    travelEstimated
    freeFrom
    freeUntil
  }

  fragment MobileLeg on TravelLeg {
    minutes
    mode
    estimated
  }
`);

export const MobileArrangementDocument = graphql(`
  query MobileArrangement($id: ID!, $dayId: ID!) {
    trip(id: $id) {
      id
      day(id: $dayId) {
        id
        arrangement {
          better
          reason
          plan {
            ...MobileDayPlanFields
          }
        }
      }
    }
  }
`);

export const ArrangeMobileDayDocument = graphql(`
  mutation ArrangeMobileDay($dayId: ID!) {
    arrangeDay(dayId: $dayId) {
      id
      activities {
        id
        startTime
      }
    }
  }
`);

export const UndoArrangeMobileDayDocument = graphql(`
  mutation UndoArrangeMobileDay($dayId: ID!, $stops: [StopTimeInput!]!) {
    undoArrangeDay(dayId: $dayId, stops: $stops) {
      id
    }
  }
`);

export const UpdateMobilePlanningDocument = graphql(`
  mutation UpdateMobilePlanning($tripId: ID!, $pace: Pace!, $getAround: GetAround!) {
    updateTripPlanning(tripId: $tripId, pace: $pace, getAround: $getAround) {
      id
      pace
      getAround
    }
  }
`);

export type DayPlan = NonNullable<NonNullable<MobileDayPlanQuery['trip']>['day']>['plan'];
export type TravelLeg = NonNullable<DayPlan['backToStay']>;
export type Issue = DayPlan['issues'][number];
