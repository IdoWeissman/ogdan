import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView } from 'react-native';
import { TripAssistant } from '../components/TripAssistant';
import { assistant } from '../lib/assistant';
import { renderScreen, trip, tripContext } from './render';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const fetchStatus = jest.spyOn(assistant, 'fetchStatus');
const ask = jest.spyOn(assistant, 'ask');
const confirm = jest.spyOn(assistant, 'confirmSuggestion');
const ready = { enabled: true, semantic: false, remaining: 12, limit: 20 };

const card = {
  type: 'suggestion' as const,
  id: 'card-1',
  tool: 'add_expense' as const,
  args: { description: 'Taxi', amount: '18.00' },
};

/** The assistant as the trip layout holds it: always mounted, opened by a button. */
function InTrip() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Pressable testID="reopen" onPress={() => setOpen(true)} />
      <TripAssistant open={open} onClose={() => setOpen(false)} />
    </>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  fetchStatus.mockResolvedValue(ready);
  ask.mockResolvedValue(undefined);
  confirm.mockResolvedValue(undefined);
});

describe('Trip assistant', () => {
  test('loading: a skeleton and no composer', async () => {
    fetchStatus.mockReturnValue(new Promise(() => undefined));
    await renderScreen(<InTrip />, { inTrip: true });
    expect(screen.getAllByTestId('skeleton', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.queryByTestId('assistant-input')).toBeNull();
  });

  test('error: says so and tries again', async () => {
    fetchStatus.mockRejectedValueOnce(new Error('offline'));
    await renderScreen(<InTrip />, { inTrip: true });
    expect(await screen.findByText("We couldn't reach the assistant.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Who owes whom?')).toBeTruthy();
  });

  test('off: says it is unavailable, without a composer', async () => {
    fetchStatus.mockResolvedValue({ ...ready, enabled: false, remaining: 0 });
    await renderScreen(<InTrip />, { inTrip: true });
    expect(await screen.findByText(/isn't available right now/)).toBeTruthy();
    expect(screen.queryByTestId('assistant-input')).toBeNull();
  });

  test('used up: nothing more can be asked today', async () => {
    fetchStatus.mockResolvedValue({ ...ready, remaining: 0 });
    await renderScreen(<InTrip />, { inTrip: true });
    expect(await screen.findByText(/You've used today's questions/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Who owes whom?'));
    expect(ask).not.toHaveBeenCalled();
  });

  test('a starter is asked, and its source opens the booking', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) => {
      onEvent({
        type: 'source',
        id: 'S1',
        kind: 'BOOKING',
        title: 'Casa do Largo',
        path: 'bookings/b1',
      });
      onEvent({ type: 'text', text: 'You stay at **Casa do Largo** [S1].' });
    });
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText('Where are we staying?'));
    expect(ask.mock.calls[0]!.slice(0, 3)).toEqual([
      trip.id,
      'Where are we staying?',
      { history: [], cards: [] },
    ]);
    await fireEvent.press(await screen.findByLabelText('Source: Casa do Largo'));
    expect(router.navigate).toHaveBeenCalledWith(`/trips/${trip.id}/bookings/b1`, {
      withAnchor: true,
    });
    expect(screen.queryByTestId('trip-assistant')).toBeNull();
  });

  test('an answer carries on while closed, and the next question sends the conversation', async () => {
    let finish = () => {};
    ask.mockImplementationOnce(async (_trip, _q, _history, onEvent) => {
      await new Promise<void>((resolve) => (finish = resolve));
      onEvent({ type: 'text', text: 'Maya owes Ido.' });
    });
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText('Who owes whom?'));
    expect(screen.getByText('Thinking…')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('close-assistant'));
    await act(async () => finish());
    await fireEvent.press(screen.getByTestId('reopen'));
    expect(await screen.findByText('Maya owes Ido.')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('assistant-input'), ' How much? ');
    await fireEvent.press(screen.getByTestId('assistant-send'));
    expect(ask.mock.calls[1]!.slice(1, 3)).toEqual([
      'How much?',
      {
        history: [
          { role: 'user', content: 'Who owes whom?' },
          { role: 'assistant', content: 'Maya owes Ido.' },
        ],
        cards: [],
      },
    ]);
  });

  test('a failed answer says why and leaves the composer usable', async () => {
    ask.mockRejectedValueOnce(new Error("Couldn't reach Ogdan."));
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    expect(await screen.findByText("Couldn't reach Ogdan.")).toBeTruthy();
    // Try again asks the same question in the failed one's place.
    ask.mockImplementationOnce(async (_trip, _q, _history, onEvent) =>
      onEvent({ type: 'text', text: 'Dinner at 20:00.' }),
    );
    await fireEvent.press(screen.getByTestId('assistant-retry'));
    expect(await screen.findByText('Dinner at 20:00.')).toBeTruthy();
    expect(ask.mock.calls[1]!.slice(1, 3)).toEqual(["What's next?", { history: [], cards: [] }]);
    expect(screen.queryByText("Couldn't reach Ogdan.")).toBeNull();
    expect(screen.getAllByText("What's next?")).toHaveLength(1);
    await fireEvent.changeText(screen.getByTestId('assistant-input'), 'Again');
    expect(screen.getByTestId('assistant-send')).toBeEnabled();
  });

  test('a suggestion is saved only on Confirm; a failure keeps the card', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) => onEvent(card));
    confirm.mockRejectedValueOnce(new Error('Try later.'));
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    expect(await screen.findByText('Taxi · €18.00')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Confirm: Taxi · €18.00'));
    expect(await screen.findByText('Try later.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Confirm: Taxi · €18.00'));
    expect(await screen.findByText('Added to the trip')).toBeTruthy();
    expect(screen.queryByText('Confirm')).toBeNull();
    await fireEvent.press(screen.getByText('See expenses'));
    expect(router.navigate).toHaveBeenCalledWith(`/trips/${trip.id}/expenses`, {
      withAnchor: true,
    });
  });

  test('a corrected suggestion replaces the earlier one, which can be brought back', async () => {
    ask.mockImplementationOnce(async (_trip, _q, _history, onEvent) => onEvent(card));
    ask.mockImplementationOnce(async (_trip, _q, _history, onEvent) =>
      onEvent({ ...card, replaces: 1, args: { ...card.args, amount: '20.00' } }),
    );
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    await fireEvent.changeText(screen.getByTestId('assistant-input'), 'Make it 20');
    await fireEvent.press(screen.getByTestId('assistant-send'));
    expect(await screen.findByText('Taxi · €20.00')).toBeTruthy();
    expect(screen.getByText('Replaced · Taxi · €18.00')).toBeTruthy();
    expect(screen.getAllByTestId('assistant-confirm')).toHaveLength(1);
    await fireEvent.press(screen.getByText('Undo'));
    expect(screen.getAllByTestId('assistant-confirm')).toHaveLength(2);
  });

  test('a dismissed suggestion can be brought back', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) => onEvent(card));
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    await fireEvent.press(await screen.findByLabelText('Dismiss: Taxi · €18.00'));
    expect(screen.queryByTestId('assistant-confirm')).toBeNull();
    await fireEvent.press(screen.getByText('Undo'));
    expect(screen.getByTestId('assistant-confirm')).toBeTruthy();
  });

  test('Stop ends the answer, keeps what was written and ignores the rest', async () => {
    let late = () => {};
    ask.mockImplementationOnce(async (_trip, _q, _history, onEvent) => {
      onEvent({ type: 'text', text: 'Maya owes' });
      await new Promise<void>((resolve) => (late = resolve));
      onEvent({ type: 'text', text: ' Ido.' });
    });
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText('Who owes whom?'));
    await fireEvent.press(screen.getByTestId('assistant-stop'));
    expect(ask.mock.calls[0]![4]!.aborted).toBe(true);
    await act(async () => late());
    expect(screen.getByText('Maya owes')).toBeTruthy();
    expect(screen.getByText('Stopped.')).toBeTruthy();
    expect(screen.getByTestId('assistant-send')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ask again'));
    expect(ask.mock.calls[1]![1]).toBe('Who owes whom?');
    expect(screen.queryByText('Stopped.')).toBeNull();
  });

  test('the end is scrolled to again once a longer answer is on screen', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) =>
      onEvent({ type: 'text', text: 'Maya owes Ido.' }),
    );
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText('Who owes whom?'));
    // The mocked ScrollView's methods are the same functions on every instance.
    const { scrollToEnd } = Reflect.construct(ScrollView, [{}]) as { scrollToEnd: jest.Mock };
    const grow = () => fireEvent(screen.getByText('Maya owes Ido.'), 'contentSizeChange', 390, 900);

    scrollToEnd.mockClear();
    await grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(scrollToEnd).toHaveBeenCalledTimes(2));

    // Someone who scrolls up in between is left there.
    await grow();
    await fireEvent(screen.getByText('Maya owes Ido.'), 'scrollBeginDrag');
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 300)));
    expect(scrollToEnd).toHaveBeenCalledTimes(3);
  });

  test('a long answer is shown from its question', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) =>
      onEvent({ type: 'text', text: 'A long day.' }),
    );
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    const { scrollTo } = Reflect.construct(ScrollView, [{}]) as { scrollTo: jest.Mock };
    const layout = (y: number, height: number) => ({
      nativeEvent: { layout: { x: 0, y, width: 390, height } },
    });
    await fireEvent(screen.getByTestId('assistant-question'), 'layout', layout(500, 40));
    await fireEvent(screen.getByTestId('assistant-conversation'), 'layout', layout(0, 600));
    await fireEvent(screen.getByText('A long day.'), 'contentSizeChange', 390, 1000);
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent(screen.getByText('A long day.'), 'contentSizeChange', 390, 2000);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 484, animated: false });
    // A question taller than the screen leaves half of it for the answer.
    await fireEvent(screen.getByTestId('assistant-question'), 'layout', layout(500, 900));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1084, animated: false });
  });

  test('a card dismissed after its Confirm may have worked says so', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) => onEvent(card));
    confirm.mockRejectedValueOnce(new Error('Dropped.'));
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.press(await screen.findByText("What's next?"));
    await fireEvent.press(await screen.findByLabelText('Confirm: Taxi · €18.00'));
    // An answer that is only a card is read out too.
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Add expense\. Taxi · €18\.00/));
    await fireEvent.press(await screen.findByLabelText('Dismiss: Taxi · €18.00'));
    expect(screen.getByText('It may already be on the trip.')).toBeTruthy();
    expect(screen.getByText('See expenses')).toBeTruthy();
  });

  test('a half-typed question is kept while closed', async () => {
    await renderScreen(<InTrip />, { inTrip: true });
    await fireEvent.changeText(await screen.findByTestId('assistant-input'), 'Where do');
    await fireEvent.press(screen.getByTestId('close-assistant'));
    await fireEvent.press(screen.getByTestId('reopen'));
    expect((await screen.findByTestId('assistant-input')).props.value).toBe('Where do');
  });

  test('a viewer sees a note instead of Confirm', async () => {
    ask.mockImplementation(async (_trip, _q, _history, onEvent) => onEvent(card));
    await renderScreen(<InTrip />, { inTrip: true, context: { ...tripContext, canEdit: false } });
    await fireEvent.press(await screen.findByText("What's next?"));
    await waitFor(() => expect(screen.getByText(/Viewers can't add/)).toBeTruthy());
    expect(screen.queryByText('Confirm')).toBeNull();
  });
});
