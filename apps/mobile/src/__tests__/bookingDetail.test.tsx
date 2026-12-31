import { expect, jest, test } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import * as router from 'expo-router';
import BookingDetailScreen, {
  BookingDetailViewDocument,
} from '../../app/(app)/trips/[id]/bookings/[bookingId]';
import { isolated } from '../../../web/src/lib/format';
import type { BookingDetailViewQuery } from '../gql/graphql';
import { renderScreen, trip } from './render';

type Booking = NonNullable<NonNullable<BookingDetailViewQuery['trip']>['booking']>;

const file = (id: string, fileName: string, mimeType: string): Booking['attachments'][number] => ({
  __typename: 'Attachment',
  id,
  fileName,
  mimeType,
  sizeBytes: 3072,
  url: `https://files.example.com/${id}`,
});

const booking: Booking = {
  __typename: 'Booking',
  id: 'booking-1',
  type: 'STAY',
  status: 'CONFIRMED',
  source: 'EMAIL',
  title: 'Casa do Largo',
  provider: null,
  confirmationCode: 'ABC123',
  bookingUrl: null,
  startLocal: '2030-05-01T15:00',
  endLocal: '2030-05-05T11:00',
  location: null,
  address: null,
  price: null,
  currency: null,
  travellers: null,
  notes: null,
  carRental: null,
  missingFields: [],
  createdAt: '2030-04-01T10:00:00.000Z',
  createdBy: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
  segments: [],
  attachments: [
    file('f1', 'stay.eml', 'message/rfc822'),
    file('f2', 'tickets.pdf', 'application/pdf'),
  ],
};

test('a file says whether it opens or is downloaded', async () => {
  jest.spyOn(router, 'useLocalSearchParams').mockReturnValue({ bookingId: booking.id });
  await renderScreen(<BookingDetailScreen />, {
    inTrip: true,
    mocks: [
      {
        request: {
          query: BookingDetailViewDocument,
          variables: { id: trip.id, bookingId: booking.id },
        },
        result: {
          data: {
            __typename: 'Query',
            trip: { __typename: 'Trip', id: trip.id, booking, reminders: [] },
          } satisfies BookingDetailViewQuery,
        },
      },
    ],
  });
  expect(await screen.findByRole('link', { name: 'Download stay.eml, 3 KB' })).toBeTruthy();
  expect(screen.getByText(`${isolated('3 KB')} · download`)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open tickets.pdf, 3 KB' })).toBeTruthy();
  expect(screen.getByText(`${isolated('3 KB')} · open`)).toBeTruthy();
});
