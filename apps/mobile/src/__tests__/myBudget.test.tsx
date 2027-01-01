import { describe, expect, jest, test } from '@jest/globals';
import type { MockLink } from '@apollo/client/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SaveMyBudgetDocument } from '../../app/(app)/trips/[id]/expenses/budget';
import { TripExpensesDocument } from '../../app/(app)/trips/[id]/expenses/index';
import MyBudgetScreen from '../../app/(app)/trips/[id]/expenses/my-budget';
import { failing, renderScreen, trip } from './render';

jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
}));

/** Nothing loaded: the form starts empty, as before the first budget. */
const noExpensesYet: MockLink.MockedResponse = {
  request: { query: TripExpensesDocument, variables: { id: trip.id } },
  result: { data: { __typename: 'Query', me: null, trip: null } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

describe('My budget', () => {
  test('says only the viewer sees it, and refuses an empty amount', async () => {
    await renderScreen(<MyBudgetScreen />, { inTrip: true, mocks: [noExpensesYet] });
    expect(screen.getByText('Set my budget')).toBeTruthy();
    expect(screen.getByText(/^Just for you, in EUR\..*nobody else sees it\.$/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Save budget'));
    expect(await screen.findByText('Enter an amount like 2500.')).toBeTruthy();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  test('saves the amount and goes back to Mine', async () => {
    await renderScreen(<MyBudgetScreen />, {
      inTrip: true,
      mocks: [
        noExpensesYet,
        {
          request: {
            query: SaveMyBudgetDocument,
            variables: { tripId: trip.id, budget: '450.00' },
          },
          result: { data: { setMyBudget: { __typename: 'Trip', id: trip.id } } },
        },
      ],
    });
    await fireEvent.changeText(screen.getByTestId('budget-amount'), '450');
    await fireEvent.press(screen.getByText('Save budget'));
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith({
        pathname: '/trips/[id]/expenses',
        params: { id: trip.id, tab: 'mine' },
      }),
    );
  });

  test('a failed save says so and keeps the amount', async () => {
    await renderScreen(<MyBudgetScreen />, {
      inTrip: true,
      mocks: [noExpensesYet, failing(SaveMyBudgetDocument, { tripId: trip.id, budget: '450.00' })],
    });
    jest.mocked(router.dismissTo).mockClear();
    await fireEvent.changeText(screen.getByTestId('budget-amount'), '450');
    await fireEvent.press(screen.getByText('Save budget'));
    expect(
      await screen.findByText("Couldn't reach Ogdan. Check your connection and try again."),
    ).toBeTruthy();
    expect(screen.getByDisplayValue('450')).toBeTruthy();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });
});
