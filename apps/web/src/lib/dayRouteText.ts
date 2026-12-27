import type { DayRoute, RouteWay } from './dayRoute';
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
  /** The board's narrow column, for a day with one link: a line, and how it goes. */
  short: string;
  shortWay: string;
  /** There too: how many stops it leaves out. */
  shortMissing: string;
  /** `short`: there, where a part has no heading over it, its two lines. */
  parts: { name: string; about: string; short: { name: string; about: string } }[];
} {
  const from = route.from && isolated(route.from);
  const [stay, ride] = [route.toStay, route.toRide].map((end) => end && isolated(end));
  const to = stay ?? ride ?? null;
  const { after, until, between } = route.rides;
  const [noPlace, alone, notJoining] = [route.withoutPlace, route.alone, out].map((titles) =>
    titles.length === 1 ? isolated(titles[0]!) : titles.length,
  );
  const missing = route.withoutPlace.length + route.alone.length + out.length;
  const single = route.parts.length === 1;
  /** Nothing on the way: to the stay, or to where a ride leaves. */
  const back = route.stops === 0 && single;
  const short = today ? t.shortRest : t.short;
  const title = back ? t.back(to ?? '') : today ? t.rest : t.day;
  const way = (w: RouteWay | null) => w && (w === 'CAR' ? t.byCar : t.onFoot);
  return {
    title,
    about: list([
      back
        ? from
          ? t.ends(from, null, false)
          : stay && t.whereYouStay
        : today
          ? t.fromHere(to)
          : t.ends(from, to, route.back),
      route.stops > 0 && t.stops(route.stops),
      way(route.way),
      after && t.after(isolated(after)),
      until && (ride ? t.forRide : t.until)(isolated(until)),
      between.length > 0 && t.between(between.map(isolated).join(', ')),
      noPlace && t.noPlace(noPlace),
      alone && t.alone(alone),
      notJoining && t.notJoining(notJoining),
    ]),
    short: back ? title : list([short, route.stops > 0 && t.stops(route.stops)]),
    shortWay: list([way(route.way)]),
    shortMissing: missing > 0 ? t.leavesOut(missing) : '',
    parts: route.parts.map((p, i) => {
      const end = isolated(p.to);
      const goes = p.stops
        ? t.stops(p.stops)
        : p.ends === 'STAY' && !p.from
          ? t.partBack(end)
          : t.partTo(end);
      const start = p.from && isolated(p.from);
      const ends = p.stops
        ? t.partEnds(start, end, p.ends === 'STOP')
        : start && t.ends(start, null, false);
      // said once for the whole day when its parts agree
      const about = list([ends, !route.way && way(p.way)]);
      return {
        name: list([t.part(i + 1), goes]),
        about,
        short: { name: list([short, t.part(i + 1)]), about: list([goes, ends, way(p.way)]) },
      };
    }),
  };
}
