import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it } from 'vitest';
import { MeDocument } from '../lib/session';
import { RequireAuth } from './AppLayout';

const request = { query: MeDocument };
const signedIn = {
  request,
  result: {
    data: {
      me: {
        __typename: 'User' as const,
        id: 'u1',
        name: 'Ido',
        email: 'ido@example.test',
        signInMethods: ['PASSWORD' as const],
        language: null,
      },
    },
  },
};

const open = (mocks: React.ComponentProps<typeof MockedProvider>['mocks']) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={['/private']}>
        <Routes>
          <Route path="/sign-in" element="The sign-in page" />
          <Route element={<RequireAuth />}>
            <Route path="/private" element="The private page" />
          </Route>
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

it('says the connection failed instead of asking to sign in', async () => {
  open([{ request, error: new TypeError('Failed to fetch') }, signedIn]);
  expect(await screen.findByText(/Couldn't reach Ogdan/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('The private page')).toBeTruthy();
});

it('asks to sign in when signed out', async () => {
  open([{ request, result: { data: { me: null } } }]);
  expect(await screen.findByText('The sign-in page')).toBeTruthy();
});

it('asks to sign in when the API says the session is over', async () => {
  const over = new CombinedGraphQLErrors({
    errors: [{ message: 'Sign in', extensions: { code: 'UNAUTHENTICATED' } }],
  });
  open([{ request, error: over }]);
  expect(await screen.findByText('The sign-in page')).toBeTruthy();
});
