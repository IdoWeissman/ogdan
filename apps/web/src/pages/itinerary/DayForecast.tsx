import {
  awaitsWeather,
  clearAtNight,
  dayWeather,
  degreesText,
  forecastText,
  type TripForecast,
} from '../../lib/weather';
import { WeatherIcon } from '../overview/TripScene';

/** The day's weather under its date (rules §2 · 03 Forecast): "Rain until 13:00 · 12–16°". */
export function DayForecastLine({ date, forecast }: { date: string; forecast: TripForecast }) {
  const f = dayWeather(date, forecast);
  if (!f) return awaitsWeather(date, forecast) ? <div className="h-5" /> : null;
  const { when, degrees } = forecastText(f, forecast.now);
  return (
    <p className="flex min-h-5 items-center gap-1.5 text-meta text-ink-secondary">
      <span className="flex text-accent-strong">
        <WeatherIcon condition={f.condition} night={clearAtNight(f, forecast.now)} />
      </span>
      <span>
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
    <span aria-hidden="true" className="flex h-4 items-center gap-1 text-accent-strong">
      {f && (
        <>
          <WeatherIcon condition={f.condition} night={clearAtNight(f, forecast.now)} size={16} />
          <span className="text-meta leading-none font-semibold text-ink-secondary figures">
            {degreesText(f.high)}
          </span>
        </>
      )}
    </span>
  );
}
