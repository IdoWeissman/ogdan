import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackupsSection, BackupTrack, PickBackupDialog } from './Backups';
import { BackupIdeasDocument, type Backup, type ItineraryActivity, type PlanNote } from './queries';

vi.mock('../../lib/trip', () => ({
  useTrip: () => ({ trip: { id: 't1', currency: 'EUR', members: [{}, {}] } }),
}));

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

const track = (actions: Parameters<typeof BackupTrack>[0]['actions'], of = two) =>
  render(
    <MockedProvider>
      <BackupTrack plan={of} actions={actions}>
        <p>Riverside walk</p>
      </BackupTrack>
    </MockedProvider>,
  );

describe('BackupTrack', () => {
  it('desktop: arrows go through the options and stop at the ends', () => {
    wide(true);
    const onSwitch = vi.fn();
    track({ switching: null, onOpen: () => undefined, onSwitch });
    const next = screen.getByRole('button', { name: 'Next option for Riverside walk' });
    expect(screen.getByText('Plan · 2 backups')).toBeTruthy();
    fireEvent.click(next);
    // read out with its name, not only its number
    expect(screen.getByText('Backup 1 of 2: MAAT museum')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Do this instead: MAAT museum' }));
    expect(onSwitch).toHaveBeenCalledWith(two, two.backups[0]);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Backup 2 of 2: Aquarium')).toBeTruthy();
  });

  it.each([true, false])('the only backup goes by its name (desktop: %s)', (desktop) => {
    wide(desktop);
    track({ switching: null, onOpen: () => undefined }, plan(backup('MAAT museum')));
    expect(screen.getByText('Backup: MAAT museum')).toBeTruthy();
    if (!desktop) {
      fireEvent.click(screen.getByRole('button', { name: 'Backup: MAAT museum' }));
      expect(screen.getByText('Back to the plan')).toBeTruthy();
    }
  });

  it('phones: one line walks through them and back to the plan', () => {
    wide(false);
    track({ switching: null, onOpen: () => undefined });
    fireEvent.click(screen.getByRole('button', { name: '2 backups: Riverside walk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next backup: Riverside walk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to the plan: Riverside walk' }));
    expect(screen.getByText('2 backups')).toBeTruthy();
    expect(screen.getByText('Plan: Riverside walk')).toBeTruthy();
    // viewers can look, not switch
    expect(screen.queryByText('Do this instead')).toBeNull();
  });
});

it.each([
  [true, 1],
  [false, 0],
])('the second tap of a double tap doesn’t switch (desktop: %s)', (desktop, times) => {
  wide(desktop);
  // long after the taps of the tests before
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + (desktop ? 10_000 : 20_000));
  const onSwitch = vi.fn();
  track({ switching: null, onOpen: () => undefined, onSwitch });
  const show = desktop ? 'Next option for Riverside walk' : '2 backups: Riverside walk';
  fireEvent.click(screen.getByRole('button', { name: show }), { detail: 1 });
  const instead = screen.getByRole('button', { name: 'Do this instead: MAAT museum' });
  fireEvent.click(instead, { detail: 2 });
  expect(onSwitch).toHaveBeenCalledTimes(times);
  now.mockRestore();
});

it('a backup that was booked says so', () => {
  wide(false);
  const booking = { id: 'b1', type: 'OTHER', confirmationCode: 'SB-40718' };
  const surf = { ...backup('Surfboard hire'), booking } as Backup;
  track({ switching: null, onOpen: () => undefined }, plan(surf));
  expect(screen.getByText('Booked · SB-40718')).toBeTruthy();
});

describe('switching', () => {
  const booked = { ...two, booking: { id: 'b1', type: 'TICKET' } } as unknown as ItineraryActivity;

  it('says it is being saved, and takes no second press', () => {
    wide(false);
    const onSwitch = vi.fn();
    track({ switching: 'MAAT museum', onOpen: () => undefined, onSwitch });
    fireEvent.click(screen.getByRole('button', { name: '2 backups: Riverside walk' }));
    const saving = screen.getByRole('button', { name: 'Switching…: MAAT museum' });
    fireEvent.click(saving);
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('says beforehand that the booking stays, to those who can switch', () => {
    wide(false);
    const says = 'Switching doesn’t cancel the booking for Riverside walk.';
    const { unmount } = track(
      { switching: null, onOpen: () => undefined, onSwitch: () => undefined },
      booked,
    );
    expect(screen.getAllByText(says)).toHaveLength(2);
    unmount();
    track({ switching: null, onOpen: () => undefined }, booked);
    expect(screen.queryByText(says)).toBeNull();
  });
});

describe('BackupsSection', () => {
  const section = (p: ItineraryActivity, onAdd?: () => void, notes: PlanNote[] = []) =>
    render(
      <BackupsSection
        plan={p}
        notes={notes}
        actions={{ switching: null, onOpen: () => undefined }}
        onAdd={onAdd}
      />,
    );

  it('says that the weather is theirs too, once there are any', () => {
    const storm = {
      message: 'Storms, so check that the backup is indoors',
      activityId: null,
      blocking: false,
    };
    const { unmount } = section(two, undefined, [storm]);
    expect(screen.getByText('Storms, so check that the backup is indoors')).toBeTruthy();
    unmount();
    section(plan(), () => undefined, [storm]);
    expect(screen.queryByText('Storms, so check that the backup is indoors')).toBeNull();
  });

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

it('the group’s ideas come with their votes, the most wanted first', async () => {
  const idea = (title: string, voteCount: number) => ({
    __typename: 'Activity' as const,
    id: title,
    title,
    location: null,
    costPerPerson: null,
    voteCount,
  });
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: BackupIdeasDocument, variables: { id: 't1' } },
          result: {
            data: {
              __typename: 'Query',
              trip: {
                __typename: 'Trip',
                id: 't1',
                voteThreshold: 3,
                proposals: [idea('Bike ride', 0), idea('Surf lesson', 2)],
              },
            },
          },
        },
      ]}
    >
      <PickBackupDialog
        plan={two}
        onClose={() => undefined}
        onAdd={() => undefined}
        onPicked={() => Promise.resolve()}
      />
    </MockedProvider>,
  );
  const first = await screen.findByText('2 of 3 votes');
  const second = screen.getByText('No votes yet');
  expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});
