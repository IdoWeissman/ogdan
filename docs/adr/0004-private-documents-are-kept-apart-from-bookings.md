# Private documents are kept apart from bookings

A travel insurance policy is one person's paper, not the group's: it can hold ID numbers and medical details. Everything stored as a booking or an attachment is the group's. Members and viewers read it, the importer sends it to an AI model, the trip assistant searches its text and the calendar link carries its code. So private documents have their own tables (`PrivateDocument`, its files and its shares), their own upload route and one filter for every read (`visibleDocuments` in `apps/api/src/documents/service.ts`).

A document belongs to a trip membership. Only its owner sees it until they share it with members they choose or with everyone on the trip; the trip's owner gets no special access. Leaving the trip deletes it, and a member who leaves loses what was shared with them.

The types are insurance, passport or ID, visa, driving licence, health document, and other, which its owner names. They share the same columns (issuer, number, phone, validity dates, notes, files) and differ in their words (only other has a name). A new type is a value in `PrivateDocumentType` plus its code in `apps/web/src/lib/documents.ts` and its words in the `documents` i18n area. Phone apps already installed must know a type before the API can return it, so ship it in the app first.

## Considered Options

- **A booking type with a "private" flag**: the least new code, but every booking and attachment query, the assistant's index, the MCP tools and the calendar feed would have to remember the flag, and one that forgot it would leak a policy.
- **Separate tables** (chosen): code that doesn't know about private documents can't show them.

## Consequences

Files are only stored, never read, so the owner types the details in. The trip assistant can't answer questions about a policy. Changes publish no live update, because an event would tell the group that a private document exists.
