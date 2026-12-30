import { Linking } from 'react-native';
import { useMessages } from '../../lib/language';
import { useToast } from '../Toast';

/** Opens a Google Maps link; one that can't open says so, with Try again. */
export function useOpenMaps(): (url: string) => void {
  const messages = useMessages();
  const toast = useToast();
  const open = (url: string) => {
    Linking.openURL(url).catch(() =>
      toast(messages.itinerary.route.openFailed, {
        kind: 'error',
        action: { label: messages.common.tryAgain, onPress: () => open(url) },
      }),
    );
  };
  return open;
}
