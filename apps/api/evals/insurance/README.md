# Insurance-reading evals

How well Ogdan fills in the private document form from a travel insurance policy
(`src/documents/insurance.ts`, and `insuranceAi.ts` when the person agrees to the AI).

`cases.ts` holds invented policies; `test/insurance-eval.test.ts` keeps them all passing.

## Your real files

They hold ID numbers and medical details, so they stay in `private/`, which git ignores.

```
apps/api/evals/insurance/private/
  cases.json
  policy-1.pdf      # .pdf, .eml, .msg, .png or .jpg
```

One entry per file, with the answers written from the document (`null`: it doesn't state it):

```json
[
  {
    "id": "family-policy",
    "file": "policy-1.pdf",
    "trip": { "startDate": "2027-03-04", "endDate": "2027-03-10" },
    "expect": {
      "issuer": "Example Cover",
      "number": "ETC-2047-7781",
      "phone": "+1 202 555 0143",
      "validFrom": "2027-03-04",
      "validUntil": "2027-03-11"
    }
  }
]
```

```bash
pnpm --filter @ogdan/api eval:insurance --private        # Ogdan's own code; nothing leaves the computer
pnpm --filter @ogdan/api eval:insurance --private --ai   # sends the files to the Claude API with your key
```

"Wrong and not marked" is the number to keep at zero: nobody is told to look at those. The output
shows verdicts only; add `--verbose` to see the values.
