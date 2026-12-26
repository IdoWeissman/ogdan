import type { DayRoute } from './dayRoute';
import type { Messages } from './i18n/messages';

/** A name inside a sentence of the other direction keeps its own. */
const isolated = (name: string) => `\u2068${name}\u2069`;

/** What the route's row says, on the web and in the phone app (rules §2 · 03 Directions for the day). */
export function dayRouteText(
  route: DayRoute,
  /** Titles of the shown stops the viewer is out of: not on their route. */
  out: readonly string[],
  today: boolean,
  t: Messages['itinerary']['route'],
): { title: string; about: string; parts: { name: string; stops: string }[] } {
  const from = route.fromStay && isolated(route.fromStay);
  const to = route.toStay && isolated(route.toStay);
  const [noPlace, notJoining] = [route.withoutPlace, out].map((titles) =>
    titles.length === 1 ? isolated(titles[0]!) : titles.length,
  );
  const back = route.stops === 0;
  return {
    title: back ? t.back(to ?? '') : today ? t.rest : t.day,
    about: [
      back ? t.whereYouStay : today ? t.fromHere(to) : t.ends(from, to),
      !back && t.stops(route.stops),
      route.noTransit && t.notByTransit,
      noPlace && t.noPlace(noPlace),
      notJoining && t.notJoining(notJoining),
    ]
      .filter(Boolean)
      .join(' · '),
    parts: route.parts.map((p, i) => ({
      name: t.part(i + 1, p.from && isolated(p.from), isolated(p.to)),
      stops: p.stops ? t.stops(p.stops) : '',
    })),
  };
}
