import { graphql } from '../gql';
import type { PrivateDocumentQuery } from '../gql/graphql';

export const PrivateDocumentListDocument = graphql(`
  query PrivateDocumentList($id: ID!) {
    trip(id: $id) {
      id
      privateDocuments {
        id
        ...PrivateDocumentFields
        files {
          id
        }
      }
    }
  }

  fragment PrivateDocumentFields on PrivateDocument {
    id
    type
    title
    isMine
    isNew
    issuer
    number
    phone
    validFrom
    validUntil
    notes
    sharedWithAll
    owner {
      id
      name
    }
    sharedWith {
      id
      name
    }
  }
`);

/** Everything about them, with links to the files; those last 5 minutes. */
export const PrivateDocumentDocument = graphql(`
  query PrivateDocument($id: ID!) {
    trip(id: $id) {
      id
      privateDocuments {
        id
        ...PrivateDocumentFields
        files {
          id
          fileName
          mimeType
          sizeBytes
          url
        }
      }
    }
  }
`);

/** The viewer's own on all their trips, to copy one to this trip. */
export const MyPrivateDocumentsDocument = graphql(`
  query MyPrivateDocuments {
    myPrivateDocuments {
      id
      ...PrivateDocumentFields
      trip {
        id
        name
      }
    }
  }
`);

export const CreatePrivateDocumentDocument = graphql(`
  mutation CreatePrivateDocument($tripId: ID!, $id: ID!, $input: PrivateDocumentInput!) {
    createPrivateDocument(tripId: $tripId, id: $id, input: $input) {
      id
      sharedWithAll
      sharedWith {
        id
        name
      }
    }
  }
`);

export const UpdatePrivateDocumentDocument = graphql(`
  mutation UpdatePrivateDocument($id: ID!, $input: PrivateDocumentInput!) {
    updatePrivateDocument(id: $id, input: $input) {
      id
      sharedWithAll
      sharedWith {
        id
        name
      }
    }
  }
`);

/** Shared with the viewer and opened now: no longer new. */
export const SeePrivateDocumentDocument = graphql(`
  mutation SeePrivateDocument($id: ID!) {
    seePrivateDocument(id: $id) {
      id
      isNew
    }
  }
`);

export const DeletePrivateDocumentDocument = graphql(`
  mutation DeletePrivateDocument($id: ID!) {
    deletePrivateDocument(id: $id)
  }
`);

export const DeletePrivateDocumentFileDocument = graphql(`
  mutation DeletePrivateDocumentFile($id: ID!) {
    deletePrivateDocumentFile(id: $id)
  }
`);

export type PrivateDocumentFull = NonNullable<
  PrivateDocumentQuery['trip']
>['privateDocuments'][number];
