# Bookings

## Sub-features
- Bookings list (`/trips/:tripId/bookings`) with **Filter by type**, and booking details (`/trips/:tripId/bookings/:bookingId`) with Edit, Move to another trip and Delete booking.
- Add booking, in two steps. Collect: drop or choose files, **Paste email text**, or **Enter manually**. Review: each found booking as a form, then **Save N booking(s)**.
- **Calendar & reminders**: the calendar feed link, reminder switches and resetting the link.
- **Private documents**, above the filters: a member's own papers: travel insurance, passport or ID, visa, driving licence, health document, other (`?document=new`, `?document=:id`), seen only by its owner until they share it with chosen people or everyone. An insurance's file has **Fill in from this file**, then **Let AI read it** for what is missing. On phones two or more fold into one row ("6 documents") that opens the list; on a wider screen six or more start with four and **Show all 6**.

## How to get to it (user POV)
Open a trip, then **Bookings**, then **Add booking** in the header (a second one shows when the list is empty).

## Driving it with Playwright
- `node .claude/skills/verify-ogdan/journeys/import-booking.mjs mobile` pastes an invented confirmation, saves the booking, checks its confirmation code in the API, then deletes every booking whose code starts with `VF-`.
- Paste path: `getByRole('button', { name: 'Add booking' }).first()`, `getByRole('button', { name: 'Paste email text' })`, `getByRole('textbox', { name: 'Confirmation email' }).fill(text)`, **Read text**, `getByRole('button', { name: /^Review 1 booking/ })`, `getByRole('button', { name: /^Save 1 booking/ })`. Saving one booking opens its details page.
- Text the rule-based parser reads (no AI key needed): `Subject: Booking confirmation for <title>` then `Tickets x4 · 16 May 2027 at 20:00 · Order #<CODE> · Total €120.00`.
- `node .claude/skills/verify-ogdan/journeys/booking-filters.mjs mobile` checks that the seeded surfboard hire is under **Other**, not **Dining**, in English and Hebrew, and that the seeded bike hire (a date without a time) never shows 00:00 on the list, its page or the itinerary.
- `node .claude/skills/verify-ogdan/journeys/private-documents.mjs mobile` fills the form in from an invented policy (`scripts/demo-policy.mjs`), asks the demo AI for the phone after agreeing, adds a policy with a file, opens the file by its link and compares it with what was uploaded, checks through the API as Maya that she can't see it, shares it, takes it back, deletes it, and shows the section and form in Hebrew. On the way it checks the insurance row on the Overview and its "ends before the trip" line, that **Change** opens the form at who can see it and comes back to it, that a failed upload says who can already see the details, that a slow delete says so and can't be cancelled, that the calendar fits at 390px with text at 200%, on a phone that the list starts folded with a booking day on the first screen, that the calendar's years to come are in view, that a date field's description says its date, that an old delete error doesn't come back, the "ends before the trip" and "Expired" warnings, that a wide screen starts with four documents, that a phone without a country code gets a warning, that the fields are off during a slow save, that a change of type sets the insurer aside, that Back asks before it drops what was typed, that arrow keys choose the type, that words are refused as a phone, that a save without a connection keeps the form, that a file it can't store is refused when picked, that a name shows everywhere and in the delete question, that a failed delete keeps the focus, the calendar's month and year, and that a lost connection doesn't show the sign-in page. The seed gives the demo account its own policy (a day short of the trip), passport, licence and allergy letter, the policy Maya shared and Noa's passport (ends soon after it).
- Proof: `trip(id) { bookings { id title confirmationCode } }`. Delete with `deleteBooking(id)`.

## Gotchas
- "Confirmation email" names both a hidden file input and the paste textarea: select by role `textbox`.
- Without `ANTHROPIC_API_KEY` the importer uses only its rule-based parsers (JSON-LD and text rules); a format they don't know returns nothing. Invented examples live in `apps/api/test/parse.test.ts`; never paste a real person's email.
- Files are stored in memory (`STORAGE_DRIVER=memory`, set by `up.sh`) and vanish when the API stops.
- Hebrew: `journeys/bookings-itinerary-hebrew.mjs` opens Bookings, a booking, Add booking, the Itinerary board and a day plan with `?lang=he` and checks the page is right to left.
