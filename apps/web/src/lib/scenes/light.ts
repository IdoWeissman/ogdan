import type { Light } from './palette';

/**
 * Sunrise and sunset at the destination, "HH:MM". The same time twice: the sun doesn't rise.
 * "00:00" to "24:00": it doesn't set.
 */
export interface SunTimes {
  sunrise: string;
  sunset: string;
}

/** For when the destination's own sun times aren't known. */
const USUAL: SunTimes = { sunrise: '06:30', sunset: '19:00' };
/** How long the light stays warm after sunrise and around sunset, in minutes. */
const MORNING = 120;
const BEFORE_SUNSET = 60;
const AFTER_SUNSET = 30;

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** What the sky looks like at `now` ("HH:MM" at the destination). */
export function lightAt(now: string, sun: SunTimes | null): Light {
  const { sunrise, sunset } = sun ?? USUAL;
  const t = minutes(now);
  const up = minutes(sunrise);
  const down = minutes(sunset);
  if (down === up) return 'night';
  // In a far north summer the sun sets after midnight: "sunset" is then before "sunrise".
  if (down < up) return t >= up || t < down ? 'day' : 'night';
  if (t < up || t >= down + AFTER_SUNSET) return 'night';
  if (t >= down - BEFORE_SUNSET) return 'sunset';
  return t < up + MORNING ? 'morning' : 'day';
}
