import type { PrivateDocumentType } from '../../gql/graphql';
import { DOCUMENT_CODES } from '../../lib/documents';

/** A private document's type, in one width so the names line up (rules §2 · 08). */
export const DocumentChip = ({ type }: { type: PrivateDocumentType }) => (
  <span
    aria-hidden="true"
    className="w-12 shrink-0 rounded-chip bg-accent-tint py-0.5 text-center text-xs font-extrabold tracking-[0.04em] text-accent-strong max-[15rem]:hidden"
  >
    {DOCUMENT_CODES[type]}
  </span>
);
