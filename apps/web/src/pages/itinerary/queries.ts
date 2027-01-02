import { graphql } from '../../gql';
import type { DayPlansQuery, ItineraryQuery } from '../../gql/graphql';
import type { WeatherAdvice } from '../../lib/weather';

export const ItineraryDocument = graphql(`
  query Itinerary($id: ID!) {
    trip(id: $id) {
      id
      currency
      assistantEnabled
      getAround
      days {
        id
        date
        position
        activities {
          ...ItineraryActivity
        }
        bookingEntries {
          kind
          time
          plan {
            id
          }
          segment {
            id
            number
            fromCode
            fromName
            toCode
            toName
            departLocal
            arriveLocal
          }
          booking {
            id
            type
            title
            provider
            startLocal
            endLocal
            confirmationCode
            missingFields
            location
            address
            place {
              id
              googlePlaceId
              lat
              lng
            }
          }
        }
        carRental {
          day
          days
          isPickUp
          isDropOff
          booking {
            id
            title
            endLocal
          }
        }
        stay {
          ...DayStay
        }
        nextStay {
          ...DayStay
        }
      }
      unplannedActivities {
        ...ItineraryActivity
      }
    }
  }

  fragment DayStay on StayNight {
    night
    nights
    isCheckIn
    isCheckOut
    booking {
      id
      title
      startLocal
      endLocal
      location
      address
      place {
        id
        googlePlaceId
        lat
        lng
      }
    }
  }

  fragment ItineraryActivity on Activity {
    ...PlanFields
    replacedBooking {
      id
      type
      title
      confirmationCode
    }
    backups {
      ...PlanFields
    }
  }

  fragment PlanFields on Activity {
    id
    title
    description
    link
    location
    startTime
    partOfDay
    durationMinutes
    costPerPerson
    suggestedByAi
    createdBy {
      id
      name
    }
    ...PlanJoining
    booking {
      id
      type
      confirmationCode
      location
      address
      startLocal
      endLocal
      segments {
        id
        fromCode
        fromName
        toCode
        toName
        departLocal
        arriveLocal
      }
      place {
        id
        googlePlaceId
        lat
        lng
      }
    }
    place {
      id
      googlePlaceId
      lat
      lng
    }
  }
`);

/** In or out, for the viewer; null takes the answer back. */
export const SetJoiningDocument = graphql(`
  mutation SetJoining($activityId: ID!, $joining: Boolean) {
    setJoining(activityId: $activityId, joining: $joining) {
      id
      ...PlanJoining
    }
  }

  fragment PlanJoining on Activity {
    joining {
      id
      name
    }
    notJoining {
      id
      name
    }
    viewerJoining
  }
`);

export const MoveActivityDocument = graphql(`
  mutation MoveActivity($input: MoveActivityInput!) {
    moveActivity(input: $input) {
      id
      position
    }
  }
`);

export const AddActivityDocument = graphql(`
  mutation AddActivity($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

export const UpdateActivityDocument = graphql(`
  mutation UpdateActivity($input: UpdateActivityInput!) {
    updateActivity(input: $input) {
      ...ItineraryActivity
    }
  }
`);

export const RemoveActivityDocument = graphql(`
  mutation RemoveActivity($activityId: ID!) {
    removeActivity(activityId: $activityId)
  }
`);

export const RestoreActivityDocument = graphql(`
  mutation RestoreActivity($activityId: ID!) {
    restoreActivity(activityId: $activityId) {
      id
    }
  }
`);

/** Does a backup instead of its plan, which becomes a backup in its place. */
export const SwitchToBackupDocument = graphql(`
  mutation SwitchToBackup($activityId: ID!) {
    switchToBackup(activityId: $activityId) {
      id
    }
  }
`);

/** Keeps an open idea as a backup of a plan; without a plan, sends a backup back to the ideas. */
export const SetBackupForDocument = graphql(`
  mutation SetBackupFor($activityId: ID!, $planId: ID) {
    setBackupFor(activityId: $activityId, planId: $planId) {
      id
    }
  }
`);

/** The group's open ideas, to pick a backup from. */
export const BackupIdeasDocument = graphql(`
  query BackupIdeas($id: ID!) {
    trip(id: $id) {
      id
      voteThreshold
      proposals(status: PROPOSED) {
        id
        title
        location
        costPerPerson
        voteCount
      }
    }
  }
`);

/** Asks the AI what else could be done at a plan's time; saves nothing. */
export const SuggestBackupsDocument = graphql(`
  mutation SuggestBackups($planId: ID!, $besides: [String!]) {
    suggestBackups(planId: $planId, besides: $besides) {
      title
      why
      location
      durationMinutes
    }
  }
`);

export const AddBackupsDocument = graphql(`
  mutation AddBackups($planId: ID!, $backups: [BackupInput!]!) {
    addSuggestedBackups(planId: $planId, backups: $backups) {
      id
      title
    }
  }
`);

/** Day plans load after the board, so the board never waits on travel times or opening hours. */
export const DayPlansDocument = graphql(`
  query DayPlans($id: ID!) {
    trip(id: $id) {
      id
      pace
      getAround
      days {
        id
        plan {
          ...DayPlanFields
        }
      }
    }
  }

  fragment DayPlanFields on DayPlan {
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
        ...Leg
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
      ...Leg
    }
    travelEstimated
    freeFrom
    freeUntil
  }

  fragment Leg on TravelLeg {
    minutes
    mode
    estimated
  }
`);

export const DayArrangementDocument = graphql(`
  query DayArrangement($tripId: ID!, $dayId: ID!) {
    trip(id: $tripId) {
      id
      day(id: $dayId) {
        id
        arrangement {
          better
          savedMinutes
          reason
          plan {
            ...DayPlanFields
          }
        }
      }
    }
  }
`);

export const ArrangeDayDocument = graphql(`
  mutation ArrangeDay($dayId: ID!) {
    arrangeDay(dayId: $dayId) {
      id
      activities {
        id
        startTime
      }
    }
  }
`);

export const UndoArrangeDayDocument = graphql(`
  mutation UndoArrangeDay($dayId: ID!, $stops: [StopTimeInput!]!) {
    undoArrangeDay(dayId: $dayId, stops: $stops) {
      id
    }
  }
`);

export const UpdateTripPlanningDocument = graphql(`
  mutation UpdateTripPlanning($tripId: ID!, $pace: Pace!, $getAround: GetAround!) {
    updateTripPlanning(tripId: $tripId, pace: $pace, getAround: $getAround) {
      id
      pace
      getAround
    }
  }
`);

export type DayPlan = NonNullable<DayPlansQuery['trip']>['days'][number]['plan'];
export type TravelLeg = NonNullable<DayPlan['backToStay']>;
export type PlanIssue = DayPlan['issues'][number];
/** What's said about a plan: an issue the API found, or the forecast's advice. */
export type PlanNote = Pick<PlanIssue, 'message' | 'activityId' | 'blocking'> & {
  /** What the forecast's advice is about. */
  weather?: WeatherAdvice['condition'];
};
export type Day = NonNullable<ItineraryQuery['trip']>['days'][number];
export type ItineraryActivity = Day['activities'][number];
/** What the group can do instead of a plan. The board gives it its plan's day and time. */
export type Backup = ItineraryActivity['backups'][number];
export const UNPLANNED = 'unplanned';

export const ImportPlacesDocument = graphql(`
  mutation ImportPlaces(
    $tripId: ID!
    $places: [ImportedPlaceInput!]!
    $scheduleNow: Boolean
    $dayId: ID
  ) {
    importPlaces(tripId: $tripId, places: $places, scheduleNow: $scheduleNow, dayId: $dayId) {
      id
      place {
        id
      }
    }
  }
`);

/** Asked for on its own, so a slow forecast never holds up the days. */
export const TripForecastDocument = graphql(`
  query TripForecast($id: ID!) {
    trip(id: $id) {
      id
      forecast {
        date
        low
        high
        condition
        from
        until
        atTimes
        withRain
        sunrise
        sunset
      }
    }
  }
`);
