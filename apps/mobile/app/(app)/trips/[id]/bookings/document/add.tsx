import { router, useLocalSearchParams } from 'expo-router';
import { PrivateDocumentForm } from '../../../../../../src/components/PrivateDocumentForm';
import { useTrip } from '../../../../../../src/lib/trip';

/** Add a private document (rules §2 · 08). */
export default function AddPrivateDocumentScreen() {
  const { trip } = useTrip();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const done = () =>
    router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });
  return <PrivateDocumentForm type={type === 'INSURANCE' ? type : null} onDone={done} />;
}
