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
import { WeatherIcon } from '../overview/TripScene';

/**
 * The day's weather under its date (rules §2 · 03 Forecast): "Rain until 13:00 · 12–16°", or why it
 * has none. `board`: in short, with the other days beside it. `place`: names where the forecast is for.
 */
export function DayForecastLine({
  date,
  forecast,
  board = false,
  place,
}: {
  date: string;
  forecast: TripForecast;
  board?: boolean;
  place?: string;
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
      <span>
        {place && (
          <>
            <bdi>{place}</bdi> ·{' '}
          </>
        )}
        <span className="font-bold figures">{when}</span> ·{' '}
        <span className="figures">{degrees}</span>
      </span>
    </p>
  );
}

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
