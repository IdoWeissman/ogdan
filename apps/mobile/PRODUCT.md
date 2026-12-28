# Product

<!-- impeccable:product-schema 1 -->

The Ogdan phone app. This file stands in for the root `PRODUCT.md` when design work happens in `apps/mobile`; the root file covers the website and the product as a whole. Both apps share one product, one set of trips and one rulebook (`docs/design-rules.md`).

## Platform

android

## Users

**Groups of friends or family on a trip together.** The app is for the "during the trip" half: a traveller holding a phone, often one-handed and in a hurry, checking what's next, finding a booking code or address, adding an expense right after paying, seeing who owes whom. Every shared change is live for the rest of the group, on the web and on other phones; personal expenses and personal budgets are seen only by their owner, and a private document (such as travel insurance) only by its owner until they share it.

They can also plan from the app: start a trip, add and move activities and bookings, propose and vote, set budgets, invite people.

**Secondary: portfolio reviewers**, who enter through _Explore with the demo account_ on the sign-in screen.

## Product Purpose

Ogdan replaces the mix of group chat, shared docs, spreadsheets and a separate expense app with one shared trip that everyone sees update live. The app puts that trip in each traveller's pocket. Success means nobody has to ask the group for a time, an address or a code, and an expense is recorded before the receipt is lost.

## Positioning

The same all-in-one, live, group-deciding trip as the website, plus what the website can't do: file a Google Wallet payment as a trip expense, and take a booking shared from another app.

## Operating Context

- Portrait only, on phones. No tablet layout exists.
- A trip has five tabs (Overview, Itinerary, Bookings, Proposals, Expenses), with Members and Ask (the trip assistant) in the trip header. Roles are owner, editor and viewer, as on the web.
- Outside a trip: Your trips, New trip, Settings, sign in, create account, forgot and reset password, joining by invite link, deleting the account, and choosing a trip for something shared to the app.
- Phones get a new version in two ways: over the air for JavaScript-only changes, and through Google Play for native ones (`apps/mobile/README.md` → "Updates").

## Capabilities and Constraints

- Expo SDK 58, React Native and Expo Router, against the same GraphQL API as the website. Formatting and booking rules, and the translated strings, are imported from `apps/web/src/lib`, so both apps say things the same way.
- **Android first, iOS later.** Only Android has a store listing. The iPhone app has not been released or designed for on its own terms. When it is, revisit the platform value above (`adaptive` is the candidate).
- Android only today: Google Wallet capture, Continue with Google, sharing a booking to the app, invite and reset links that open the app, and the Google Play update dialog.
- **Captured payments stay on the phone** until their owner files them (ADR 0003). Nothing about an unfiled payment reaches the server, the web or another phone.
- **Private documents** are kept apart from bookings (ADR 0004): their files are only stored, never read, so the assistant can't answer from them, and changes to them publish no live update.
- The app needs a connection: the itinerary, bookings and expenses aren't saved on the phone for offline use.
- Design tokens live in `src/theme/tokens.ts`, and a test fails when they drift from the website's.
- Money is exact, balances are always shown signed, and the assistant's suggestions are saved only after the user confirms.

## Brand Commitments

- Name: **Ogdan** in English, **אוגדן** in Hebrew, with the tagline "Your trip binder" / "כל הטיול בתיק אחד". The Android id stays `app.nislope`, and must: installed apps depend on it.
- Copy is sentence case; buttons are verbs. A section or action has the same name here as on the website.
- The visual world is the website's **Platform**, specified in `docs/design-rules.md` and the root `DESIGN.md`.

## Evidence on Hand

- A seeded demo account, reachable from the sign-in screen.
- Every pull request that changes the app is run on an Android emulator, at the default text size and at 1.6×, with screenshots of each.
- Store release notes in English and Hebrew in `store/release-notes/`.
- No testimonials, ratings, download numbers or press are recorded. Do not invent any.

## Product Principles

1. **Find it in seconds, one-handed.** The next thing, a booking code and "add expense" are always a short reach away.
2. **Everyone sees the same trip, now.** A change made on one phone shows on the others and on the web without a refresh.
3. **Trust before automation.** Imported bookings and the assistant's suggestions are confirmed by a person; a captured payment is filed without asking only once its owner turns that on.
4. **Payments are their owner's business.** A payment read from Google Wallet stays on the phone until the person files it, and is deleted if they dismiss it.
5. **One product, two apps.** Behaviour, wording and rules match the website unless the phone gives a reason to differ.

## Accessibility & Inclusion

- `docs/design-rules.md` binds the app too: text contrast ≥ 4.5:1, touch targets ≥ 44px, colour never the only signal, works at 390px width.
- Text grows with the phone's font size up to 1.6× (tab labels to 1.2×), and every screen must still work at that size.
- Every screen ships in English and Hebrew, with a right-to-left layout in Hebrew. Content may mix both languages, and each run keeps its own direction.
- Required of every screen: a screen reader name on every control, and motion that respects the phone's reduced-motion setting.
