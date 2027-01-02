import { useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { graphql } from '../../gql';
import type { ItineraryDaysQuery } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { useToast } from '../Toast';
import { dayTitle, UNPLANNED } from './planDays';

const MovePlanDocument = graphql(`
  mutation MovePlan($input: MoveActivityInput!) {
    moveActivity(input: $input) {
      id
      position
    }
  }
`);

export const RemovePlanDocument = graphql(`
  mutation RemovePlan($activityId: ID!) {
    removeActivity(activityId: $activityId)
  }
`);

const RestorePlanDocument = graphql(`
  mutation RestorePlan($activityId: ID!) {
    restoreActivity(activityId: $activityId) {
      id
    }
  }
`);

type Trip = NonNullable<ItineraryDaysQuery['trip']>;
type Plan = Trip['days'][number]['activities'][number];

/** An opened plan's Move and Remove, each with Undo, for Itinerary and the day plan. */
export function usePlanActions({
  days,
  unplanned,
  today,
}: {
  days: Trip['days'];
  unplanned: Trip['unplannedActivities'];
  today: string;
}) {
  const it = useMessages().itinerary;
  const toast = useToast();
  const [move] = useMutation(MovePlanDocument, { refetchQueries: 'active' });
  const [remove, { loading: removing }] = useMutation(RemovePlanDocument, {
    refetchQueries: 'active',
  });
  const [restore] = useMutation(RestorePlanDocument, { refetchQueries: 'active' });
  const [removeFailed, setRemoveFailed] = useState<string | null>(null);

  const undo = (onPress: () => void, label = it.sheet.undo) => ({ action: { label, onPress } });

  const moveTo = async (plan: Plan, target: string, at?: number) => {
    const from = days.find((d) => d.activities.some((a) => a.id === plan.id));
    const was = (from?.activities ?? unplanned).findIndex((a) => a.id === plan.id);
    const toDay = days.find((d) => d.id === target);
    const position = at ?? (toDay ? toDay.activities.length : unplanned.length);
    try {
      await move({
        variables: { input: { activityId: plan.id, dayId: toDay?.id ?? null, position } },
      });
      toast(
        toDay
          ? it.sheet.moved(plan.title, dayTitle(toDay, today))
          : it.sheet.movedUnplanned(plan.title),
        // `at` = this is the Undo itself
        at === undefined
          ? undo(() => void undoMove.current(plan, from?.id ?? UNPLANNED, Math.max(was, 0)))
          : 'info',
      );
    } catch (err) {
      toast(messageFromError(err, it.moveFailed), 'error');
    }
  };
  // Undo is pressed after the refetch, so it must see the days as they are then.
  const undoMove = useRef(moveTo);
  useEffect(() => {
    undoMove.current = moveTo;
  });

  /** True once it's off the itinerary, with its backups; else `removeFailed` says why not. */
  const removePlan = async (id: string, title: string, backups: number): Promise<boolean> => {
    setRemoveFailed(null);
    try {
      await remove({ variables: { activityId: id } });
    } catch (err) {
      setRemoveFailed(messageFromError(err, it.sheet.removeFailed));
      return false;
    }
    toast(
      backups ? it.backups.removedWith(title, backups) : it.sheet.removed(title),
      undo(() => {
        restore({ variables: { activityId: id } }).then(
          () => toast(it.sheet.restored(title)),
          (err) => toast(messageFromError(err, it.sheet.restoreFailed), 'error'),
        );
      }),
    );
    return true;
  };

  const removeAll = async (ids: string[], after?: () => void) => {
    try {
      for (const activityId of ids) await remove({ variables: { activityId } });
      after?.();
    } catch (err) {
      toast(messageFromError(err, it.sheet.removeFailed), 'error');
    }
  };
  /** Undo of Add; `after` it worked. */
  const takeBack = (ids: string | string[], after?: () => void) =>
    undo(() => void removeAll([ids].flat(), after));

  return {
    moveTo,
    removePlan,
    removing,
    removeFailed,
    clearFailed: () => setRemoveFailed(null),
    takeBack,
    undo,
  };
}
