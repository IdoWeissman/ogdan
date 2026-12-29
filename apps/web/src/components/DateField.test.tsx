import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DateInputField } from './Fields';

it('says the chosen date, and what is wrong with it, besides its label', () => {
  const { rerender } = render(
    <DateInputField label="Valid until" value="2030-05-04" onChange={() => undefined} />,
  );
  const field = screen.getByRole('button', { name: 'Valid until' });
  expect(field).toHaveAccessibleDescription('Sat, May 4, 2030');

  rerender(
    <DateInputField
      label="Valid until"
      value="2030-05-04"
      error="Too early."
      onChange={() => undefined}
    />,
  );
  expect(field).toHaveAccessibleDescription('Sat, May 4, 2030 Too early.');
  expect(screen.getByRole('alert')).toHaveTextContent('Too early.');
});
