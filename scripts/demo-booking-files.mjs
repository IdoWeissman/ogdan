#!/usr/bin/env node
/**
 * Two invented files on a demo booking, an email and a PDF, so its Documents show both kinds of link
 * (an email is downloaded, a PDF opens). The screenshot scripts add them for a route with
 * `?files`.
 *
 *   node scripts/demo-booking-files.mjs    # by hand (API_URL, default http://localhost:4000)
 *
 * The seed can't add them, because a test API keeps files in memory.
 */
import { pathToFileURL } from 'node:url';
import { demoApi } from './demo-api.mjs';
import { policyPdf } from './demo-policy.mjs';

const EMAIL = [
  'From: bookings@example.com',
  'To: demo@example.com',
  'Subject: Your booking is confirmed',
  '',
  'Your tickets are attached.',
].join('\r\n');
const FILES = [
  ['confirmation.eml', 'message/rfc822', EMAIL],
  ['tickets.pdf', 'application/pdf', policyPdf(['TICKETS', 'Example Tours'])],
];

/** Adds the ones the booking doesn't have. `url` is the API's, or the website's that passes on to it. */
export async function addBookingFiles(url) {
  const { gql, upload, tripId } = await demoApi(url);
  // The booking that `:booking` stands for in a route.
  const [booking] = (
    await gql('query($t: ID!) { trip(id: $t) { bookings { id attachments { fileName } } } }', {
      t: tripId,
    })
  ).trip.bookings;
  const has = new Set(booking.attachments.map((a) => a.fileName));
  for (const [name, type, content] of FILES.filter(([n]) => !has.has(n))) {
    const { attachment } = await upload(`/api/trips/${tripId}/attachments`, name, type, content);
    await gql(
      'mutation($a: ID!, $b: ID!) { attachToBooking(attachmentId: $a, bookingId: $b) { id } }',
      { a: attachment.id, b: booking.id },
    );
    console.log(`Added ${name} to a demo booking.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await addBookingFiles();
