import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { ErrorState } from './States';

function Page({ load }: { load: () => Promise<boolean> }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <section aria-label="Bookings">
      {loaded ? (
        'Loaded'
      ) : (
        <ErrorState message="No answer." onRetry={() => load().then(setLoaded)} />
      )}
    </section>
  );
}

it('says that it is trying, says a failure again, and keeps the keyboard focus when it works', async () => {
  let answer: { resolve: (ok: boolean) => void; reject: (e: Error) => void };
  const load = () => new Promise<boolean>((resolve, reject) => (answer = { resolve, reject }));
  render(<Page load={load} />);
  const said = screen.getByText('No answer.');
  const button = screen.getByRole('button', { name: 'Try again' });
  button.focus();
  fireEvent.click(button);
  expect(button).toHaveTextContent('Trying again…');
  expect(button).toHaveAttribute('aria-busy', 'true');

  await act(async () => answer.reject(new Error('offline')));
  expect(button).toHaveTextContent('Try again');
  expect(button).toHaveFocus();
  expect(screen.getByText('No answer.')).not.toBe(said);

  fireEvent.click(button);
  await act(async () => answer.resolve(true));
  expect(screen.getByRole('region', { name: 'Bookings' })).toHaveFocus();
});
