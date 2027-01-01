import { jest } from '@jest/globals';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { sheetsHeld as mockSheetsHeld } from './sheets';
/**
 * Shared mocks for the screen tests: navigation and the signed-in session are stubbed so a screen
 * can render on its own, with its data coming from the mocked GraphQL responses in each test.
 */

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn(),
    canGoBack: () => true,
  },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: jest.fn(() => ({ id: 'trip-1' })),
  useGlobalSearchParams: jest.fn(() => ({})),
  usePathname: jest.fn(() => '/trips/trip-1/overview'),
  useFocusEffect: jest.fn(),
  useNavigation: jest.fn(() => ({ setParams: jest.fn() })),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(() => jest.fn()),
  Link: ({ children }: { children: unknown }) => children,
}));

jest.mock('../lib/auth', () => {
  const auth = { status: 'signedIn', signIn: jest.fn(), signOut: jest.fn() };
  return { useAuth: () => auth };
});

// A sheet says when it is on screen, as on a phone (React Native's own mock never does), unless a
// test holds it back to say so itself.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { useEffect } = jest.requireActual<typeof React>('react');
  const { View } = jest.requireActual<typeof ReactNative>('react-native');
  return {
    __esModule: true,
    default: function Modal(props: ReactNative.ModalProps) {
      const { visible, onShow } = props;
      useEffect(() => {
        if (visible !== false && !mockSheetsHeld.current) onShow?.({} as never);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it appears
      }, [visible]);
      return visible === false ? null : <View {...(props as object)} />;
    },
  };
});

// The phone's SQLite file: screens get an in-memory store (renderScreen's captureStore).
jest.mock('expo-sqlite/kv-store', () => ({ SQLiteStorage: jest.fn() }));

// The map needs its native module; the screen tests never show the map view.
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual<typeof ReactNative>('react-native');
  const Stub = (props: object) => <View {...props} />;
  return { __esModule: true, default: Stub, Marker: Stub, Polyline: Stub };
});

// `react-native` exports its components through lazy getters, so whichever test first renders a
// screen used to require (and, on a cold Jest cache, Babel-transform) ~150 React Native modules
// inside its own 5 s timeout: ~2.5 s locally, past 5 s on a busy CI runner. Loading the ones the
// app uses here, while the file is set up, keeps that one-off cost out of every test's budget.
const RN = jest.requireActual<typeof ReactNative>('react-native');
void [
  RN.AccessibilityInfo,
  RN.ActivityIndicator,
  RN.Animated,
  RN.AppState,
  RN.Easing,
  RN.Image,
  RN.KeyboardAvoidingView,
  RN.Linking,
  RN.Modal,
  RN.Platform,
  RN.Pressable,
  RN.RefreshControl,
  RN.ScrollView,
  RN.Share,
  RN.StyleSheet,
  RN.Text,
  RN.TextInput,
  RN.View,
];

// The phone's notifications (expo-notifications): permission given, nothing shown. Tests read
// what was posted from the mocks' calls, and set `useLastNotificationResponse` to a tap.
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  dismissNotificationAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  useLastNotificationResponse: jest.fn(() => undefined),
  clearLastNotificationResponse: jest.fn(),
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
