# Itinerary

## Sub-features
- Board (from 768px, day columns) or one day at a time (phones, `?day=YYYY-MM-DD`): bookings and activities in time order, Now / Next on today, day check and day plan.
- Activities: add, open, edit (day, time, length, cost, notes, link, place), move, remove. Adding, moving to another day and removing toast with **Undo**.
- Morning, Afternoon or Evening in place of a time: in the Time list of the activity form, on the card, the sheet, the day plan and Overview. While its part is on it says "Until 18:00"; a plan added for a time that has passed says so in the toast, with Show.
- Backups: another activity for the same time, in case the planned one can't happen. Swipe or press "2 backups" on the card (arrows from 768px), **Do this instead** with Undo, a backup whose booking still stands says "Booked · SB-40718", adding at a taken hour offers **Add this as a backup** (a checkbox under Time), Undo also by Ctrl+Z, after switching away from a booked plan its booking leaves the day and its directions and the new plan says "… is still booked" (the seed's "Walk to Boca do Inferno", Day 5), a link on Overview's board ("Backup: Dinner at Time Out Market", or "2 backups"), a Backups section on the opened activity (`?backup=<id>` adds one, `?ideas=<id>` picks from the open ideas, `?suggest=<id>` asks the AI: **Suggest an activity**, prepared answers with `ASSISTANT_DRIVER=demo`).
- Forecast: an icon and the high in each trip ribbon cell from today to a week ahead, and a line under the day's date and in Day plan ("Storms 09:00–14:00 · 10–14°", "Forecast available on Sat, Jan 2" further ahead, "No forecast available" when none could be had, said once on the board). Today's heading on phones has a Day plan link. `WEATHER_DRIVER=demo` has rain for three hours today, then cloudy, storms, sun and evening rain.
- Who's joining: I'm in / I'm out on an opened activity, faces on the cards, **My plans** (`?mine=1`) hides what you're out of.
- Directions for the day: one row that opens the day's stops as a route in Google Maps (phone day, one row in every coming day's board column, with how you travel and how many stops it leaves out on a second line, top of the day plan); each travel row of the day plan opens its own leg.
- Arrange this day, in the day plan (`?plan=YYYY-MM-DD`, `&arrange=1` with the suggested order): the new order around the day's bookings, old times beside new ones, and **Undo** in the toast.
- Map view (needs a Maps key, so it can't be proved in the cloud container).

## How to get to it (user POV)
Open a trip, then **Itinerary**. Press a card to open the activity; **I'm in** / **I'm out** are in its footer (while it isn't over) and **Edit** and **Remove** after its details; on a finished one or a trip of one they take the footer.

## Driving it with Playwright
- `node .claude/skills/verify-ogdan/journeys/edit-activity.mjs mobile` (or `desktop`) adds an activity on Day 5, checks the inline errors, edits notes, link and length, sees the discard question, moves it and undoes, removes it and undoes, and cleans up. Desktop also moves the card with the keyboard. The two can run at the same time.
- `node .claude/skills/verify-ogdan/journeys/whos-joining.mjs mobile` (or `desktop`) says in, out and nothing, filters with My plans, forces a failed save, and looks at both in Hebrew. The seed has Ido out of "Lunch in Sintra village" (neutral Now, no Directions) and yet to answer "Fado night" ("You in?").
- `node .claude/skills/verify-ogdan/journeys/part-of-day.mjs mobile` (or `desktop`) adds a Day 4 activity for the evening (and checks the Time list on a phone held sideways), gives it an exact time, moves it to the morning with the keyboard, opens the day plan and looks at it in Hebrew. It also adds one for 00:00 today and opens it from the toast. The seed has "Coffee at the corner café" for this morning, "Presents at Ribeira market" for this afternoon, "Petiscos before the show" for this evening and "Riverside walk to the tower" for tomorrow afternoon.
- `node .claude/skills/verify-ogdan/journeys/backups.mjs mobile` (or `desktop`) gives a Day 5 activity two backups (one typed, one from the ideas), adds two the AI suggests and undoes that, goes through them on the card, does one instead (also by keyboard, where focus must reach the new plan) and undoes, adds one at a taken hour, and looks at it in Hebrew. The seed has a backup on "Petiscos before the show" and "Fado night" (booked, so the backup says the booking stays), and two on "Riverside walk to the tower". The two can run at the same time.
- `node .claude/skills/verify-ogdan/journeys/day-directions.mjs mobile` (or `desktop`) reads the Google Maps links of today, Day 4 and its travel rows, and Fado night's own, shows Day 4 as a day between two stays (edited answer), adds stops until the day needs two parts on a phone, and looks at it in Hebrew. It checks the addresses, not Google's own page. Day 4 has three real places (the castle at 09:30, Jerónimos and Belém Tower), too tight in the morning, so Arrange this day has a better order. The phone app's day plan is a screen of its own, covered by its screen tests.
- `node .claude/skills/verify-ogdan/journeys/arrange-day.mjs mobile` (or `desktop`) opens Day 4's plan with its suggested order, checks that it goes around the car's pick-up ("Car pick-up") on the 5 minutes and leaves time to get to the next stop, uses it, undoes it, and looks at it in Hebrew. Not at the same time as another journey on Day 4.
- `node .claude/skills/verify-ogdan/journeys/day-forecast.mjs mobile` (or `desktop`) reads the forecast in the ribbon and under a day, and in Day plan, then edits the answer: a day without one, where the plans must not move, and snow below zero in Hebrew. The two can run at the same time.
- A card: `getByRole('button', { name: '<title>', exact: true })`. The drag handle is a separate button, "Drag to move <title>".
- Phones: pick a day with `getByRole('tab', { name: /^Day 5/ })`.
- Proof: `trip(id) { days { position activities { id title description link durationMinutes startTime } } }`; clean up with `removeActivity(activityId)`.

## Gotchas
- Forms are dialogs over dialogs: use `page.locator('dialog').last()`.
- With `PLACES_DRIVER=demo`, typing in What may open a suggestion list; Escape closes the list first, then asks about discarding.
- What shows as Now / Next follows the clock in Lisbon: the seed puts the trip around today, so re-seed when the database is from another day.
- Hebrew: `journeys/bookings-itinerary-hebrew.mjs`.
