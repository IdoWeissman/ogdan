import { useEffect } from 'react';
import { useMessages } from '../lib/language';
import { useNewVersion } from '../lib/newVersion';
import { useToast } from './Toast';

/**
 * Tells someone whose tab runs an old version of the site that a new one is out (rules §1.5,
 * Toast). It never refreshes by itself: that could throw away what they were typing.
 */
export function NewVersionNotice({
  running,
  refresh = () => window.location.reload(),
}: {
  running?: string;
  refresh?: () => void;
}) {
  const toast = useToast();
  const t = useMessages();
  const { waiting, dismiss } = useNewVersion(running);
  useEffect(() => {
    if (!waiting) return;
    return toast(t.update.available, {
      action: { label: t.update.refresh, onAction: refresh },
      onDismiss: dismiss,
    });
    // `refresh` is a test seam: a new function on a render must not show the message again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, dismiss, toast, t]);
  return null;
}
