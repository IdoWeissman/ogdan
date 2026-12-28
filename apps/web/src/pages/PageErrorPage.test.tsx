import { fireEvent, render, screen } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, test, vi } from 'vitest';
import { PageErrorPage } from './PageErrorPage';

test('a screen whose files are gone offers a refresh', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const Gone = lazy(() =>
    Promise.reject(new TypeError('Failed to fetch dynamically imported module')),
  );
  const refresh = vi.fn();
  const router = createMemoryRouter([
    {
      errorElement: <PageErrorPage refresh={refresh} />,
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
  expect(refresh).toHaveBeenCalledOnce();
});
