import { MockedProvider } from '@apollo/client/testing/react';
import { useApolloClient } from '@apollo/client/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { TripShellDocument } from '../lib/trip';
import { TripLayout } from './TripLayout';

const TRIP_ID = '00000000-0000-0000-0000-000000000000';

function renderWith(code: string, loadedFirst = false) {
  const mocks = [
    ...(loadedFirst
      ? [
          {
            request: { query: TripShellDocument, variables: { id: TRIP_ID } },
            result: { data: SHELL },
          },
        ]
      : []),
    {
      request: { query: TripShellDocument, variables: { id: TRIP_ID } },
      result: { errors: [new GraphQLError('nope', { extensions: { code } })] },
    },
  ];
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={[`/trips/${TRIP_ID}/expenses`]}>
        <Routes>
          <Route path="/trips/:tripId" element={<TripLayout />}>
            <Route path="expenses" element={<Typing />} />
          </Route>
          <Route path="/sign-in" element={<h1>Welcome back</h1>} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
}

const SHELL = {
  __typename: 'Query',
  me: { __typename: 'User', id: 'u1', name: 'Noa' },
  trip: {
    __typename: 'Trip',
    id: TRIP_ID,
    name: 'Lisbon',
    destination: 'Lisbon',
    startDate: '2030-05-01',
    endDate: '2030-05-05',
    currency: 'EUR',
    voteThreshold: 2,
    myRole: 'OWNER',
    timeZone: 'Europe/Lisbon',
    proposalCounts: { __typename: 'ProposalCounts', proposed: 0, scheduled: 0 },
    bookingStats: { __typename: 'BookingStats', total: 0, needsDetails: 0 },
    members: [
      {
        __typename: 'TripMember',
        role: 'OWNER',
        joinedAt: '2030-01-01',
        user: { __typename: 'User', id: 'u1', name: 'Noa', email: 'noa@example.com' },
      },
    ],
  },
} as const;

/** What a form does after saving: refresh what's on screen. */
function Typing() {
  const client = useApolloClient();
  return (
    <>
      <input aria-label="Notes" />
      <button onClick={() => void client.refetchQueries({ include: 'active' }).catch(() => {})}>
        Refresh
      </button>
    </>
  );
}

it('keeps the trip, and what is typed over it, when a refresh fails', async () => {
  let asked = 0;
  const shell = { query: TripShellDocument, variables: { id: TRIP_ID } };
  render(
    <MockedProvider
      mocks={[
        { request: shell, result: () => (asked++, { data: SHELL }) },
        { request: shell, result: () => (asked++, { errors: [new GraphQLError('lost')] }) },
      ]}
    >
      <MemoryRouter initialEntries={[`/trips/${TRIP_ID}/expenses`]}>
        <Routes>
          <Route path="/trips/:tripId" element={<TripLayout />}>
            <Route path="expenses" element={<Typing />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
  const notes = await screen.findByLabelText('Notes');
  fireEvent.change(notes, { target: { value: 'typed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => expect(asked).toBe(2));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(screen.getByLabelText('Notes')).toHaveValue('typed');
});

describe('TripLayout access errors', () => {
  it.each([
    ['FORBIDDEN', 'Trip not found'],
    ['UNAUTHENTICATED', 'Welcome back'],
  ])('leaves a trip that is on screen once a refresh says %s', async (code, text) => {
    renderWith(code, true);
    fireEvent.click(await screen.findByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('shows "Trip not found" (not sign-in) when the viewer has no access', async () => {
    renderWith('FORBIDDEN');
    expect(await screen.findByText('Trip not found')).toBeInTheDocument();
    expect(screen.queryByText('Welcome back')).not.toBeInTheDocument();
  });

  it('sends signed-out viewers to sign-in', async () => {
    renderWith('UNAUTHENTICATED');
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
  });
});
