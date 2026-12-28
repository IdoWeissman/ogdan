import { fireEvent, render, screen } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, test, vi } from 'vitest';
import { refreshPage } from '../lib/newVersion';
import { PageErrorPage } from './PageErrorPage';

vi.mock('../lib/newVersion', async (actual) => ({
  ...(await actual<object>()),
  refreshPage: vi.fn(),
}));

test('a screen whose files are gone offers a refresh', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Gone = lazy(() =>
    Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
  );
  const router = createMemoryRouter([
    {
      errorElement: <PageErrorPage />,
      children: [
        {
          path: '/',
          element: (
            <Suspense>
              <Gone />
            </Suspense>
          ),
        },
      ],
    },
  ]);
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole('heading', { name: "This page didn't load" })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(refreshPage).toHaveBeenCalledOnce();
});
