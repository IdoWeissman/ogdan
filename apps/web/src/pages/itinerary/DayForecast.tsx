import {
  boardNote,
  dayIcon,
  dayNote,
  dayReached,
  dayWeather,
  degreesText,
  forecastText,
  type TripForecast,
} from '../../lib/weather';
import type { SelectOption } from '../../components/Select';
import { WeatherIcon } from '../overview/TripScene';
import type { Column } from './Board';

/**
 * The day's weather under its date (rules §2 · 03 Forecast): "Rain until 13:00 · 12–16°", or why it
 * has none. `board`: in short, with the other days beside it, and always one line: degrees that don't
 * fit (far below zero) are left to the ribbon and the day plan. `named`: says where the forecast is for.
 */
export function DayForecastLine({
  date,
  forecast,
  board = false,
  named = false,
}: {
  date: string;
  forecast: TripForecast;
  board?: boolean;
  named?: boolean;
}) {
  const f = dayWeather(date, forecast);
  if (!f) {
    const reached = dayReached(date, forecast);
    const note = (board ? boardNote : dayNote)(date, forecast);
    return reached || note ? <p className="min-h-5 text-meta text-ink-muted">{note}</p> : null;
  }
  const { when, degrees } = forecastText(f, forecast.now);
  return (
    <p className="flex min-h-5 items-center gap-1.5 text-meta text-ink-secondary">
      <span className="flex text-accent-strong">
        <WeatherIcon {...dayIcon(f, forecast.now)} />
      </span>
      <span className={board ? 'flex h-[1lh] flex-wrap gap-x-[0.5ch] overflow-hidden' : ''}>
        {named && (
          <>
            <bdi>{forecast.place}</bdi> ·{' '}
          </>
        )}
        <span className="font-bold figures">{when}</span>{' '}
        <span className="whitespace-nowrap figures">· {degrees}</span>
      </span>
    </p>
  );
}

/** Days to move to, each with its forecast, so the dry ones can be told apart. */
export const withForecast = (
  options: SelectOption[],
  columns: Column[],
  forecast: TripForecast,
): SelectOption[] =>
  options.map((o) => {
    const date = columns.find((c) => c.id === o.value)?.day?.date;
    const f = date && dayWeather(date, forecast);
    if (!f) return o;
    const { when } = forecastText(f, forecast.now);
    return {
      ...o,
      detail: `${when} · ${degreesText(f.high)}`,
      detailIcon: <WeatherIcon {...dayIcon(f, forecast.now)} size={16} />,
    };
  });

/** The day's weather in its ribbon cell: the icon and the high. */
export function RibbonForecast({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = dayWeather(date, forecast);
  return (
    <span
      aria-hidden="true"
      className="flex h-4 min-w-10 items-center gap-0.5 text-accent-strong md:gap-1"
    >
      {f && (
        <>
          <WeatherIcon {...dayIcon(f, forecast.now)} size={16} />
          <span className="text-meta leading-none font-semibold text-ink-secondary figures">
            {degreesText(f.high)}
          </span>
        </>
      )}
    </span>
  );
}
