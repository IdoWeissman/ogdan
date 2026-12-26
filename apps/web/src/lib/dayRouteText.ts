import type { DayRoute } from './dayRoute';
import type { Messages } from './i18n/messages';

/** A name inside a sentence of the other direction keeps its own. */
const isolated = (name: string) => `\u2068${name}\u2069`;

/** The dot stays with the words before it: no line starts with one. */
const list = (words: (string | false | 0 | null | undefined)[]) =>
  words.filter(Boolean).join('\u00a0· ');

/** What the route's row says, on the web and in the phone app (rules §2 · 03 Directions for the day). */
export function dayRouteText(
  route: DayRoute,
  /** Titles of the shown stops the viewer is out of: not on their route. */
  out: readonly string[],
  today: boolean,
  t: Messages['itinerary']['route'],
): {
  title: string;
  about: string;
  /** `short` is the one line of the board's narrow column. */
  parts: { name: string; about: string; short: string }[];
} {
  const from = route.fromStay && isolated(route.fromStay);
  const to = route.toStay && isolated(route.toStay);
  const { after, until, between } = route.rides;
  const [noPlace, alone, notJoining] = [route.withoutPlace, route.alone, out].map((titles) =>
    titles.length === 1 ? isolated(titles[0]!) : titles.length,
  );
  const back = route.stops === 0;
  const title = back ? t.back(to ?? '') : today ? t.rest : t.day;
  const many = route.parts.length > 1;
  return {
    title,
    about: list([
      back ? t.whereYouStay : today ? t.fromHere(to) : t.ends(from, to),
      !back && t.stops(route.stops),
      route.byCar && t.byCar,
      after && t.after(isolated(after)),
      until && t.until(isolated(until)),
      between.length > 0 && t.between(between.map(isolated).join(', ')),
      noPlace && t.noPlace(noPlace),
      alone && t.alone(alone),
      notJoining && t.notJoining(notJoining),
    ]),
    parts: route.parts.map((p, i) => {
      const end = isolated(p.to);
      return {
        name: p.stops
          ? list([t.part(i + 1), t.stops(p.stops)])
          : list([t.part(i + 1), t.partBack(end)]),
        about: p.stops ? t.partEnds(p.from && isolated(p.from), end) : '',
        short: back ? title : many ? t.shortPart(i + 1, route.parts.length) : t.short(route.stops),
      };
    }),
  };
}
