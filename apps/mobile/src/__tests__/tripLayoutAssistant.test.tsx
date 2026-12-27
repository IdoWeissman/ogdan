import { beforeEach, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import TripLayout from '../../app/(app)/trips/[id]/_layout';
import { assistant } from '../lib/assistant';
import { TripEventsDocument, TripShellDocument } from '../lib/trip';
import { renderScreen, trip } from './render';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-router/js-tabs', () => {
  const Tabs = () => null;
  Tabs.Screen = () => null;
  return { Tabs };
});

const path = jest.mocked(usePathname);
const params = jest.mocked(useGlobalSearchParams);
const mocks = [
  {
    request: { query: TripShellDocument, variables: { id: trip.id } },
    result: {
      data: {
        __typename: 'Query',
        me: { __typename: 'User', id: 'user-1', name: 'Maya Cohen' },
        trip,
      },
    },
  },
  {
    request: { query: TripEventsDocument, variables: { tripId: trip.id } },
    delay: Infinity,
    result: { data: {} },
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  params.mockReturnValue({});
  path.mockReturnValue('/trips/trip-1/overview');
  jest
    .spyOn(assistant, 'fetchStatus')
    .mockResolvedValue({ enabled: true, semantic: false, remaining: 5, limit: 20 });
});

test('Ask opens the assistant, and another screen opening closes it', async () => {
  const { rerender } = await renderScreen(<TripLayout />, { mocks });
  await fireEvent.press(await screen.findByTestId('open-assistant'));
  expect(await screen.findByTestId('assistant-input')).toBeTruthy();
  path.mockReturnValue('/share');
  await rerender(<TripLayout />);
  expect(screen.queryByTestId('trip-assistant')).toBeNull();
});

test('a link with ?ask=open opens it once', async () => {
  params.mockReturnValue({ ask: 'open' });
  const { rerender } = await renderScreen(<TripLayout />, { mocks });
  expect(await screen.findByTestId('assistant-input')).toBeTruthy();
  expect(router.setParams).toHaveBeenCalledWith({ ask: undefined });
  params.mockReturnValue({});
  await rerender(<TripLayout />);
  expect(screen.getByTestId('trip-assistant')).toBeTruthy();
});

test('an answer that comes while it is closed puts a dot on Ask until it is opened', async () => {
  let finish = () => {};
  jest
    .spyOn(assistant, 'ask')
    .mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  await renderScreen(<TripLayout />, { mocks });
  await fireEvent.press(await screen.findByTestId('open-assistant'));
  await fireEvent.press(await screen.findByText('Who owes whom?'));
  await fireEvent.press(screen.getByTestId('close-assistant'));
  expect(screen.queryByTestId('new-answer')).toBeNull();
  await act(async () => finish());
  expect(screen.getByTestId('new-answer')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('open-assistant'));
  expect(screen.queryByTestId('new-answer')).toBeNull();
});
