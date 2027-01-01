# Ogdan features (website)

One file per user-facing feature: how a person reaches it, how to drive it with Playwright through `scripts/session.mjs`, and what proves it works. Routes are in `apps/web/src/App.tsx`.

| Feature | File | Journey |
|---|---|---|
| Sign in (demo account, email and password) | [sign-in.md](sign-in.md) | `journeys/sign-in.mjs` |
| Trips: list and create | [trips.md](trips.md) | `journeys/create-trip.mjs` |
| Expenses: add, edit, delete, budget, home currency, filters | [expenses.md](expenses.md) | `journeys/add-expense.mjs` |
| Expenses: Spending stats (Group and Mine tabs, by category, by day and average per day; remembered open/closed, `?stats=open` / `?stats=day`, a bar filters the list) | [spending-stats.md](spending-stats.md) | `journeys/spending-stats.mjs` |
| Bookings: list, add, import a confirmation | [bookings.md](bookings.md) | `journeys/import-booking.mjs` |
| Itinerary: add, open, edit, move and remove an activity, with Undo; day check and day plan; the forecast on each day | [itinerary.md](itinerary.md) | `journeys/edit-activity.mjs`, `journeys/day-forecast.mjs` |
| Settings: name and currency | [settings.md](settings.md) | `journeys/settings-currency.mjs` |
| Members: Remove confirmation (says the member's personal expenses on the trip will be deleted; settles Daniel first, cancels, cleans up) | (this row) | `journeys/remove-member.mjs` |
| Segmented controls: the highlight slides (200ms ease-out), instant under reduced motion; keyboard unchanged (Proposals status tabs) | (this row) | `journeys/segmented-slide.mjs` |
| Switches: the knob slides 18px and the track fades to accent (200ms ease-out), instant under reduced motion (Leave out of budget in Add expense, Starting soon in Calendar & reminders, which it turns back) | (this row) | `journeys/switch-slide.mjs` |
| Trip assistant (Ask): an answer with sources, a suggested expense confirmed, a source opened (prepared answers, `ASSISTANT_DRIVER=demo`; 20 questions a day per account) | (this row) | `journeys/trip-assistant.mjs` |
| New version message: a tab with an old version offers Refresh, closing keeps it quiet (Escape gives the focus back), a page's last button scrolls clear of it, it waits for dialogs and unsaved text, and a page that breaks offers the same refresh (simulated: the release by `releaseNewVersion` in `scripts/qa-lib.mjs`, the broken page by an API answer without its expenses) | (this row) | `journeys/new-version.mjs` |
| Overview scene: Lisbon drawn behind the header, the demo rain (`WEATHER_DRIVER=demo`: 14°, stops in three hours) and its line, still after five seconds and clear of the text, then sunny, sunset, clear night, snow, storm and fog (simulated: the browser's clock and the TripWeather answer), a late forecast that doesn't move the page on a narrow phone, Hebrew, and no motion under reduced motion. The API answers 300 requests a minute, so a loop over many page loads runs out | (this row) | `journeys/overview-scene.mjs` |

Other screens without a file yet: Overview (but its scene), Proposals, Members, AI assistants (`/settings/ai`), invite links (`/join/:token`), forgot and reset password.
