# Rules for anything that calls a paid AI

Every request to Claude or Voyage costs money, and anyone can sign up. So every feature that asks an AI follows these rules, in the pull request that adds it.

1. **Only the API calls an AI**, never the website or the phone app, so the key and the limits can't be got around.
2. **Signed in and allowed**: check the viewer and `requireTripRole()` before anything else.
3. **Counted before it's asked**: call `takeAi()` (`apps/api/src/assistant/usage.ts`) first, or pass it as `allow` in `AiConfig`. It limits each person and the whole site for a day, also when many requests arrive at once. Don't ask when it says no or fails, and don't give a try back when the AI fails.
4. **Pick the count**: `questions` for what someone asks, `reads` for files. A feature that costs much more, or could use up the others' share, gets a count of its own: a per-person and a site limit in `config.ts` with safe defaults, `render.yaml` and the README, and a column in both usage tables.
5. **One request has a most it can cost**: cap the output (`max_tokens`), the number of calls and retries, and everything people can type or upload (text length, list length, pages, tokens). Use `askForJson()`, which already caps PDFs and output.
6. **Only when someone asks for it**: a press or an upload. Never on every page view, key press, poll or timer, and keep an answer rather than asking twice. A scheduled job that needs an AI gets its own limit and Ido's yes first.
7. **Say so at the limit**: `RATE_LIMITED` (429 outside GraphQL) with a message in every language, no **Try again**, and the feature still works without the AI where it can.
8. **Test it**: nothing is sent once the limit is reached, and the longest input is cut or refused.
9. **Say what it costs** in the pull request: the most one request, one person and the whole site can spend in a day.

`apps/api/test/aiCallers.test.ts` lists the files that may ask an AI and where each is counted. It fails when a new one appears: follow the rules above, then add the file there.

Outside the code, a monthly spend limit in the Claude Console is the last line of defence.
