import { expect, jest, test } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { DateField } from '../components/DateField';
import { renderScreen } from './render';

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));

test('a far date is a year, a month and a day away', async () => {
  const onChange = jest.fn();
  await renderScreen(<DateField label="Valid until" value="2026-12-01" onChange={onChange} />);
  await press(/^Valid until/);
  await press(/^December 2026, choose/);
  await press('2030');
  await press('April 2030');
  await press('Tue, Apr 9, 2030');
  expect(onChange).toHaveBeenCalledWith('2030-04-09');
});

test('nothing before the earliest date can be chosen', async () => {
  await renderScreen(
    <DateField label="Valid until" value="" min="2030-06-15" onChange={() => {}} />,
  );
  await press(/^Valid until/);
  await press(/^June 2030, choose/);
  const state = (name: string) => screen.getByRole('button', { name }).props.accessibilityState;
  expect(state('2029')).toMatchObject({ disabled: true });
  await press('Later years');
  await press('2036');
  await press('January 2036');
  await press(/^January 2036, choose/);
  await press('Earlier years');
  await press('2030');
  // January 2030 is too early: it lands on the first month allowed.
  expect(state('May 2030')).toMatchObject({ disabled: true });
  expect(state('June 2030')).toMatchObject({ disabled: false, selected: true });
});
