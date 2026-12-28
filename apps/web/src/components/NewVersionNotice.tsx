import { useEffect } from 'react';
import { useMessages } from '../lib/language';
import { refreshPage, useNewVersion } from '../lib/newVersion';
import { useToast } from './Toast';

/**
 * Tells someone whose tab runs an old version of the site that a new one is out (rules §1.5,
 * Toast). It never refreshes by itself: that could throw away what they were typing.
 */
export function NewVersionNotice() {
  const toast = useToast();
  const t = useMessages();
  const { waiting, dismiss } = useNewVersion();
  useEffect(() => {
    if (!waiting) return;
    return toast(t.update.available, {
      action: { label: t.update.refresh, onAction: refreshPage },
      onDismiss: dismiss,
    });
  }, [waiting, dismiss, toast, t]);
  return null;
}
