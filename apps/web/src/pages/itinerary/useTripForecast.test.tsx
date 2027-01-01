import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TripForecastDocument } from './queries';
import { useTripForecast } from './useTripForecast';

const trip = { id: 't1', startDate: '2026-11-16', endDate: '2026-11-19', destination: 'Lisbon' };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const answersAfter = (delay: number) => {
  const mock = {
    request: { query: TripForecastDocument, variables: { id: 't1' } },
    delay,
    result: {
      data: {
        trip: {
          __typename: 'Trip' as const,
          id: 't1',
          forecast: [
            {
              __typename: 'DayForecast' as const,
              date: '2026-11-17',
              low: 10,
              high: 14,
              condition: 'STORM' as const,
              from: null,
              until: null,
              atTimes: false,
              withRain: false,
              sunrise: null,
              sunset: null,
            },
          ],
        },
      },
    },
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MockedProvider mocks={[mock]}>{children}</MockedProvider>
  );
  return renderHook(() => useTripForecast(trip, { today: '2026-11-17', time: '09:00' }), {
    wrapper,
  }).result;
};
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

it('shows a quick answer at once', async () => {
  const forecast = answersAfter(300);
  await pass(350);
  expect(forecast.current.byDay.size).toBe(1);
});

it('holds a late one until nobody is about to press what it would move', async () => {
  const forecast = answersAfter(2000);
  await pass(1500);
  expect(forecast.current.late).toBe(true);
  await pass(550);
  for (let i = 0; i < 3; i++) {
    fireEvent.pointerMove(window);
    await pass(400);
  }
  expect(forecast.current).toMatchObject({ late: true, byDay: new Map() });
  await pass(200);
  expect(forecast.current).toMatchObject({ late: false, loading: false });
  expect(forecast.current.byDay.size).toBe(1);
});
