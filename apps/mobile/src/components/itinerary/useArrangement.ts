import { useApolloClient } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { codeFromError, messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { MobileArrangementDocument, type DayPlan } from './dayPlan';

/** What Arrange this day answered: a better order to look at, or why there is none. */
type Suggestion = { better: boolean; reason: string; plan: DayPlan };

/**
 * Arrange this day's question and its answer. `basis` is the day as it was loaded: an answer about
 * a day that has changed since (an edit, another pace, somebody else's change) is dropped, also one
 * still on its way.
 */
export function useArrangement(variables: { id: string; dayId: string }, basis: unknown) {
  const t = useMessages().itinerary.dayPlan;
  const client = useApolloClient();
  const [working, setWorking] = useState(false);
  const [answer, setAnswer] = useState<{
    basis: unknown;
    suggestion?: Suggestion;
    failed?: string;
  } | null>(null);
  const latest = useRef(basis);
  useEffect(() => {
    latest.current = basis;
  });

  const suggest = async () => {
    const asked = latest.current;
    setWorking(true);
    setAnswer(null);
    try {
      const { data } = await client.query({
        query: MobileArrangementDocument,
        variables,
        fetchPolicy: 'network-only',
      });
      const suggestion = data?.trip?.day?.arrangement;
      setAnswer(
        suggestion ? { basis: asked, suggestion } : { basis: asked, failed: t.betterFailed },
      );
    } catch (err) {
      // without an answer from the API it's the connection, not the day
      const failed = messageFromError(err, codeFromError(err) ? t.betterFailed : undefined);
      setAnswer({ basis: asked, failed });
    } finally {
      setWorking(false);
    }
  };

  const current = answer && answer.basis === basis ? answer : null;
  return {
    working,
    suggestion: current?.suggestion ?? null,
    failed: current?.failed ?? null,
    suggest,
    clear: () => setAnswer(null),
  };
}
