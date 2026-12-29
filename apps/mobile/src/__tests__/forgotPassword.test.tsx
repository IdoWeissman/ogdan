import { describe, expect, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { GraphQLError } from 'graphql';
import { router } from 'expo-router';
import ForgotPasswordScreen, { AppRequestPasswordResetDocument } from '../../app/forgot-password';
import { networkError, renderScreen } from './render';

const request = {
  query: AppRequestPasswordResetDocument,
  variables: { email: 'maya@example.com' },
};

describe('Forgot password', () => {
  test('asks for an email address before sending anything', async () => {
    await renderScreen(<ForgotPasswordScreen />);
    await fireEvent.press(screen.getByText('Send reset link'));
    expect(await screen.findByText('Enter your email address.')).toBeTruthy();
  });

  test('says where the link went, and Back to sign in goes back', async () => {
    await renderScreen(<ForgotPasswordScreen />, {
      mocks: [{ request, result: { data: { requestPasswordReset: true } } }],
    });
    await fireEvent.changeText(screen.getByTestId('forgot-email'), ' maya@example.com ');
    await fireEvent.press(screen.getByText('Send reset link'));
    expect(await screen.findByText('Check your email')).toBeTruthy();
    expect(screen.getByText('maya@example.com')).toBeTruthy();
    expect(screen.getByText('Send it again')).toBeTruthy();
    await fireEvent.press(screen.getByText('Back to sign in'));
    expect(router.back).toHaveBeenCalled();
  });

  test('no account: says so and offers to create one with that email', async () => {
    const message = 'No account found for that email.';
    await renderScreen(<ForgotPasswordScreen />, {
      mocks: [
        {
          request,
          result: {
            errors: [new GraphQLError(message, { extensions: { code: 'ACCOUNT_NOT_FOUND' } })],
          },
        },
      ],
    });
    await fireEvent.changeText(screen.getByTestId('forgot-email'), 'maya@example.com');
    await fireEvent.press(screen.getByText('Send reset link'));
    expect(await screen.findByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByText('Create an account'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/sign-up',
      params: { email: 'maya@example.com' },
    });
  });

  test('a lost connection keeps the form and says so', async () => {
    await renderScreen(<ForgotPasswordScreen />, { mocks: [{ request, error: networkError }] });
    await fireEvent.changeText(screen.getByTestId('forgot-email'), 'maya@example.com');
    await fireEvent.press(screen.getByText('Send reset link'));
    expect(await screen.findByText(/reach/i)).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });
});
