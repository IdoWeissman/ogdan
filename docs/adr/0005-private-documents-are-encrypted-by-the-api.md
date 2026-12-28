# Private documents are encrypted by the API

People keep passports, licences and health papers in private documents. The database and the file store are private, but whoever gets into the hosting account, a backup or a leaked storage key could read them, and Neon's storage has no encryption setting of its own. So the API encrypts them before storing them (AES-256-GCM, `apps/api/src/documents/vault.ts`) with a key only it has, `DOCUMENTS_KEY`. Encrypted: the typed name, issuer, number, phone and notes, the files and their names. Readable: the type, the dates, who it is shared with, and a file's kind and size, because queries and lists use them.

Files can't be opened straight from the store any more. A signed link to the API opens one file for one person for 5 minutes. The API checks again who may see the document, so unsharing also ends links already handed out.

## Considered Options

- **The database's or store's own encryption**: protects a stolen disk, not a leaked account or key.
- **A key per person, made from their password**: we couldn't read documents either, but sharing, Google sign-in and password reset would each lose or complicate them.
- **One key held by the API** (chosen).

## Consequences

Losing the key loses the documents, so it is backed up outside Render (README, "Private documents key"). In production the API doesn't start without a key, and nowhere with one that opens nothing stored.

This doesn't protect against someone who controls the running server or its settings: they have the key. Copies made before encryption stay readable in the database's history until Neon deletes it.

There is no key rotation. Stored values name the key they were made with, so it can be added.

Versions from before this can't read encrypted documents: rolling back past it shows them scrambled until the newer version returns.

Going back to storing them readable would need a script that decrypts everything first.
