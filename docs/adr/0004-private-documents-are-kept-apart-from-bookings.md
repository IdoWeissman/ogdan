# Private documents are kept apart from bookings

A travel insurance policy is one person's paper, not the group's: it can hold ID numbers and medical details. Everything stored as a booking or an attachment is the group's. Members and viewers read it, the importer sends it to an AI model, the trip assistant searches its text and the calendar link carries its code. So private documents have their own tables (`PrivateDocument`, its files and its shares), their own upload route and one place for what a read may return (`apps/api/src/documents/service.ts`: `visibleDocuments` for a trip, `ownDocuments` for the person's own on all of theirs).

A document belongs to a trip membership. Only its owner sees it until they share it with members they choose or with everyone on the trip; the trip's owner gets no special access. Leaving the trip deletes it, and a member who leaves loses what was shared with them.

The types are insurance, passport or ID, visa, driving licence, health document, and other. Its owner can name any of them, and must name an other one. They share the same columns (issuer, number, phone, validity dates, notes, files) and differ in their words. A new type is a value in `PrivateDocumentType` plus its code in `apps/web/src/lib/documents.ts` and its words in the `documents` i18n area. Phone apps already installed must know a type before the API can return it, so ship it in the app first.

The same passport goes on many trips, so its owner can copy one's details to another trip (`myPrivateDocuments`, their own documents only). The copy is a new document that nobody else sees, without the files: a share given on one trip never reaches another.

## Considered Options

- **A booking type with a "private" flag**: the least new code, but every booking and attachment query, the assistant's index, the MCP tools and the calendar feed would have to remember the flag, and one that forgot it would leak a policy.
- **Separate tables** (chosen): code that doesn't know about private documents can't show them.

## Consequences

The trip assistant can't answer questions about a policy.

A file is read only for its owner, when they ask to fill in an insurance's details. Rules on our own server read it first (`apps/api/src/documents/insurance.ts`). What they miss, an AI model may look for, only after the owner agrees to send that one file: the API sends nothing without `ai=yes` in the request, and keeps no text and no consent. The other types' files are never read.

What is stored is encrypted, and files open through the API (ADR 0005).

Changes publish no live update, because an event would tell the group that a private document exists. Someone it is shared with sees "New" on it until they open it (`PrivateDocumentSeen`); its owner isn't told whether they did.
