import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackupsSection, BackupTrack } from './Backups';
import type { Backup, ItineraryActivity } from './queries';

vi.mock('../../lib/trip', () => ({ useTrip: () => ({ trip: { id: 't1', currency: 'EUR' } }) }));

const backup = (title: string) => ({ id: title, title, costPerPerson: '9.00' }) as Backup;
const plan = (...backups: Backup[]) =>
  ({ id: 'walk', title: 'Riverside walk', backups }) as unknown as ItineraryActivity;
const two = plan(backup('MAAT museum'), backup('Aquarium'));

const wide = (matches: boolean) =>
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
afterEach(() => vi.unstubAllGlobals());

const track = (actions: Parameters<typeof BackupTrack>[0]['actions']) =>
  render(
    <MockedProvider>
      <BackupTrack plan={two} actions={actions}>
        <p>Riverside walk</p>
      </BackupTrack>
    </MockedProvider>,
  );

describe('BackupTrack', () => {
  it('desktop: arrows go through the options and stop at the ends', () => {
    wide(true);
    const onSwitch = vi.fn();
    track({ switching: false, onOpen: () => undefined, onSwitch });
    const next = screen.getByRole('button', { name: 'Next option for Riverside walk' });
    expect(screen.getByText('Plan · 2 backups')).toBeTruthy();
    fireEvent.click(next);
    expect(screen.getAllByText('Backup 1 of 2')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Do this instead: MAAT museum' }));
    expect(onSwitch).toHaveBeenCalledWith(two, two.backups[0]);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getAllByText('Backup 2 of 2')).toHaveLength(2);
  });

  it('phones: one line walks through them and back to the plan', () => {
    wide(false);
    track({ switching: false, onOpen: () => undefined });
    fireEvent.click(screen.getByRole('button', { name: '2 backups: Riverside walk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next backup: Riverside walk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to the plan: Riverside walk' }));
    expect(screen.getByText('2 backups')).toBeTruthy();
    // viewers can look, not switch
    expect(screen.queryByText('Do this instead')).toBeNull();
  });
});

describe('BackupsSection', () => {
  const section = (p: ItineraryActivity, onAdd?: () => void) =>
    render(
      <BackupsSection
        plan={p}
        actions={{ switching: false, onOpen: () => undefined }}
        onAdd={onAdd}
      />,
    );

  it('says when a plan has all the backups it can', () => {
    section(plan(...['1', '2', '3', '4', '5'].map(backup)), () => undefined);
    expect(screen.getByText(/^That’s 5 backups/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a backup' })).toBeNull();
  });

  it('shows nothing to someone who can neither see nor add one', () => {
    const { container } = section(plan());
    expect(container.innerHTML).toBe('');
  });
});
