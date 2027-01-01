import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readForecast } from '../../lib/weather';
import { ActivityDialog } from './ActivityDialog';
import type { Column } from './Board';
import type { ItineraryActivity, PlanNote } from './queries';

vi.mock('../../lib/trip', () => ({
  useTrip: () => ({
    trip: {
      id: 't1',
      destination: 'Lisbon, Portugal',
      currency: 'EUR',
      members: [{ user: { id: 'u1' } }],
    },
    viewerId: 'u1',
  }),
}));

beforeAll(() => {
  // jsdom has none of these
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
});

const column = (n: number) =>
  ({
    id: `d${n}`,
    number: n,
    day: { id: `d${n}`, date: `2026-11-1${n}T00:00:00.000Z` },
    activities: [],
    isToday: n === 3,
    isPast: n < 3,
  }) as unknown as Column;
const columns = [3, 4, 5].map(column);
const forecast = readForecast(
  [],
  { startDate: '2026-11-13', endDate: '2026-11-15', destination: 'Lisbon, Portugal' },
  { today: '2026-11-13', time: '09:00' },
  false,
);
const walk = (id: string, ...backups: string[]) =>
  ({
    id,
    title: id,
    startTime: '10:00',
    durationMinutes: 60,
    partOfDay: null,
    booking: null,
    replacedBooking: null,
    place: null,
    joining: [],
    createdBy: { id: 'u1', name: 'Maya' },
    backups: backups.map((title) => ({ id: title, title })),
  }) as unknown as ItineraryActivity;
const storm = {
  kind: 'WEATHER',
  message: 'Storms expected at this time',
  blocking: false,
  weather: 'STORM',
} as unknown as PlanNote;

const sheet = (activity: ItineraryActivity, issues?: PlanNote[]) => (
  <MockedProvider>
    <ActivityDialog
      activity={activity}
      column={columns[1]!}
      columns={columns}
      forecast={forecast}
      issues={issues}
      canEdit
      movable
      over={false}
      onEdit={() => undefined}
      onMove={() => undefined}
      onRemove={() => undefined}
      removing={false}
      backups={{ switching: null, onOpen: () => undefined }}
      onAddBackup={() => undefined}
      onClose={() => undefined}
      returnFocus={() => null}
    />
  </MockedProvider>
);
const move = { name: 'Move to another day: Walk' };

describe('ActivityDialog', () => {
  it('says what to do about the weather, and only then', () => {
    const { rerender } = render(sheet(walk('Walk', 'Aquarium'), [storm]));
    expect(screen.getByRole('button', { name: 'Backup: Aquarium: Walk' })).toBeTruthy();
    expect(screen.getByRole('button', move)).toBeTruthy();
    rerender(sheet(walk('Walk', 'Aquarium')));
    expect(screen.queryByRole('button', move)).toBeNull();
  });

  it('keeps its notes as they were while the list of days is open', () => {
    const { rerender } = render(sheet(walk('Walk'), [storm]));
    fireEvent.click(screen.getByRole('button', move));
    expect(screen.getByRole('listbox')).toBeTruthy();
    rerender(sheet(walk('Walk'), []));
    expect(screen.getByText('Storms expected at this time')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(screen.queryByText('Storms expected at this time')).toBeNull();
  });

  it('does not open the list again after going to a backup and back', () => {
    const { rerender } = render(sheet(walk('Walk'), [storm]));
    fireEvent.click(screen.getByRole('button', move));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    rerender(sheet(walk('Aquarium')));
    rerender(sheet(walk('Walk'), [storm]));
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
