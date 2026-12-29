import { Fragment } from 'react';

/** Each part on its own: an English insurer mustn't reorder a Hebrew date. */
export function Parts({ parts }: { parts: string[] }) {
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && ' · '}
      <bdi>{part}</bdi>
    </Fragment>
  ));
}
