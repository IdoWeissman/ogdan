import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import BookingsScreen, { BookingListDocument } from '../../app/(app)/trips/[id]/bookings/index';
import { PrivateDocumentListDocument } from '../lib/documentQueries';
import type { BookingListQuery, PrivateDocumentListQuery } from '../gql/graphql';
import { failing, renderScreen, trip, tripDatesFit, pending } from './render';

const bookings = (list: NonNullable<BookingListQuery['trip']>['bookings']) => ({
  request: { query: BookingListDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, bookings: list },
    } satisfies BookingListQuery,
  },
});

const hotel: NonNullable<BookingListQuery['trip']>['bookings'][number] = {
  __typename: 'Booking',
  id: 'booking-1',
  type: 'STAY',
  status: 'CONFIRMED',
  title: 'Casa do Largo',
  provider: 'Booking.com',
  confirmationCode: 'ABC123',
  bookingUrl: null,
  startLocal: '2030-05-01T15:00',
  endLocal: '2030-05-05T11:00',
  price: '640.00',
  currency: 'EUR',
  travellers: 4,
  missingFields: [],
  segments: [],
  attachments: [],
};

type PrivateDocument = NonNullable<PrivateDocumentListQuery['trip']>['privateDocuments'][number];
const documents = (list: PrivateDocument[]) => ({
  request: { query: PrivateDocumentListDocument, variables: { id: trip.id } },
  result: {
    data: {
      __typename: 'Query',
      trip: { __typename: 'Trip', id: trip.id, privateDocuments: list },
    } satisfies PrivateDocumentListQuery,
  },
});
const noDocuments = documents([]);

const insurance: PrivateDocument = {
  __typename: 'PrivateDocument',
  id: 'document-1',
  type: 'INSURANCE',
  title: null,
  isMine: true,
  isNew: false,
  issuer: 'Example Travel Cover',
  number: 'ETC-1',
  phone: null,
  validFrom: null,
  validUntil: null,
  notes: null,
  sharedWithAll: false,
  owner: { __typename: 'User', id: 'user-1', name: 'Ido' },
  sharedWith: [],
  files: [],
};

describe('Bookings', () => {
  test('loading: skeletons and no error', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [pending(bookings([])), tripDatesFit, pending(noDocuments)],
    });
    // One for the private documents, two for the bookings.
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true }).length).toBe(3);
    expect(screen.queryByText('Try again')).toBeNull();
  });

  test('empty: invites the first booking', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [bookings([]), tripDatesFit, noDocuments],
    });
    expect(await screen.findByText(/No bookings yet/)).toBeTruthy();
    expect(screen.getByText('Add your first booking')).toBeTruthy();
  });

  test('loaded: lists the booking', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [bookings([hotel]), tripDatesFit, noDocuments],
    });
    expect((await screen.findAllByText(/Casa do Largo/)).length).toBeGreaterThan(0);
  });

  test('error: says what failed and offers to try again', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [failing(BookingListDocument, { id: trip.id }), tripDatesFit, noDocuments],
    });
    expect(await screen.findByText("We couldn't load the bookings.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  test('private documents: several are one row until it is tapped', async () => {
    const shared = {
      ...insurance,
      id: 'document-2',
      isMine: false,
      isNew: false,
      validUntil: '2030-05-03',
      owner: { ...insurance.owner, id: 'user-2', name: 'Maya' },
    };
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [bookings([]), tripDatesFit, documents([insurance, shared])],
    });
    const fold = await screen.findByRole('button', { name: /^2 documents/ });
    expect(fold).toBeCollapsed();
    expect(screen.getByText('Ends May 3, 2030, before the trip does')).toBeTruthy();
    // Whose it is: the viewer's own covers the trip.
    expect(screen.getByText('Shared by Maya')).toBeTruthy();
    expect(screen.queryByText('Only you')).toBeNull();
    expect(screen.getByText('Add document')).toBeTruthy();

    await fireEvent.press(fold);
    expect(screen.getByText('Only you')).toBeTruthy();
    expect(screen.getByText('Shared by Maya')).toBeTruthy();
  });

  test('private documents: warns when one ends before the trip', async () => {
    const short = { ...insurance, validUntil: '2030-05-03' };
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [bookings([]), tripDatesFit, documents([short])],
    });
    expect(await screen.findByText('Ends May 3, 2030, before the trip does')).toBeTruthy();
    expect(screen.queryByText('Until May 3, 2030')).toBeNull();
  });

  test('private documents: a failure leaves the bookings on screen', async () => {
    await renderScreen(<BookingsScreen />, {
      inTrip: true,
      mocks: [
        bookings([hotel]),
        tripDatesFit,
        failing(PrivateDocumentListDocument, { id: trip.id }),
      ],
    });
    expect(await screen.findByText('Try again')).toBeTruthy();
    expect((await screen.findAllByText(/Casa do Largo/)).length).toBeGreaterThan(0);
  });
});
