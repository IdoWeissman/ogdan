# Booking importer evals

`cases.ts` holds **invented** confirmations with their right answers; CI runs them rules-only and fails
on any regression (`eval:import --check`). They are safe to commit, but they were written by the same
people who wrote the parser, so they flatter it.

## Private cases: your real files

Real confirmations show how the importer does on documents nobody tuned for. They contain personal
data, so they live in `private/`, which git ignores and which is never committed.

```
apps/api/evals/importer/private/
  .gitignore        # "*" — belt and braces, in case the root .gitignore changes
  cases.json        # the right answers
  e-ticket.pdf      # the files themselves (.pdf, .eml, .msg, .txt, .png or .jpg)
  voucher.jpg         # a photo or screenshot; read only with --ai
```

`cases.json` lists one entry per file, with the fields you want scored (same names as in `cases.ts`;
`"price": null` means "the document states no price"):

```json
[
  {
    "id": "airline-eticket",
    "file": "e-ticket.pdf",
    "trip": { "destination": "Rome", "startDate": "2027-11-17", "endDate": "2027-11-24" },
    "expect": [{ "type": "FLIGHT", "title": "Tel Aviv ⇄ Rome", "legs": ["XQ 381", "XQ 382"] }]
  }
]
```

`trip` is optional: the trip you would add the booking to. The AI gets its place and dates, as in the
app, which matters for a date with no year. Write the answers from the document, not from what the
importer returned.

About ten files are enough to start. Prefer variety over number: a flight with a connection, a train,
a hotel, a car, a tour or ticket, one file with two bookings, one in Hebrew, one forwarded email, one
photo, and one that isn't a booking (`"expect": []`). Add every import you had to correct by hand.

Run it rules-only and AI-first, and compare:

```bash
pnpm --filter @ogdan/api eval:import --private          # rules only
pnpm --filter @ogdan/api eval:import --private --ai     # AI first (needs ANTHROPIC_API_KEY)
```

The AI report opens with three totals:

- **Wrong and not marked** is the one to bring down: nobody is told to look at these.
- **Wrong but marked "Check this"** cost a correction, but the person was warned.
- **Right but marked anyway** are needless warnings. Too many, and people stop reading them.

The first two count every scored field, a missing booking included. Only the title, code, dates, legs,
price and currency can be marked. Reports are written to `private/report*.md`.

`--ai` sends the files to the Claude API with your key, as an import in the app does, and costs a
little per file.
