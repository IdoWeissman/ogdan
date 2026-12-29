import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { usePreventRemove } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { PrivateDocumentForm } from '../components/PrivateDocumentForm';
import { FileError } from '../lib/errors';
import { readDocumentFile } from '../lib/importer';
import { UpdatePrivateDocumentDocument, type PrivateDocumentFull } from '../lib/documentQueries';
import { renderScreen, trip, tripContext } from './render';

jest.mock('../lib/importer', () => ({
  readDocumentFile: jest.fn(),
  uploadDocumentFile: jest.fn(),
}));
const read = jest.mocked(readDocumentFile);

const policy = {
  __typename: 'PrivateDocument',
  id: 'document-1',
  type: 'INSURANCE',
  title: null,
  isMine: true,
  isNew: false,
  issuer: 'My insurer',
  number: null,
  phone: null,
  validFrom: null,
  validUntil: null,
  notes: null,
  sharedWithAll: false,
  owner: { __typename: 'User', id: 'user-1', name: 'Ido' },
  sharedWith: [],
  files: [
    {
      __typename: 'PrivateDocumentFile',
      id: 'file-1',
      fileName: 'policy.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 900,
      url: 'https://example.com/policy.pdf',
    },
  ],
} as PrivateDocumentFull;

const reading = {
  issuer: 'Example Cover',
  number: 'ETC-1',
  phone: null,
  validFrom: null,
  validUntil: null,
  toCheck: [],
  canAskAi: true,
  tooLargeForAi: false,
};

const open = (
  document: PrivateDocumentFull,
  mocks: NonNullable<Parameters<typeof renderScreen>[1]>['mocks'] = [],
) =>
  renderScreen(<PrivateDocumentForm document={document} onDone={() => {}} />, {
    inTrip: true,
    mocks,
  });

describe('Leaving the form', () => {
  const guard = jest.mocked(usePreventRemove);
  const guarded = () => guard.mock.lastCall![0];

  test('asks only once something was typed, and goes on when discarded', async () => {
    await open(policy);
    const insurer = await screen.findByDisplayValue('My insurer');
    expect(guarded()).toBe(false);
    await fireEvent.changeText(insurer, 'Another');
    expect(guarded()).toBe(true);

    const repeat = jest.fn();
    const leave = () =>
      act(async () => guard.mock.lastCall![1]!({ data: { action: { type: 'GO_BACK' } }, repeat }));
    await leave();
    await fireEvent.press(await screen.findByText('Keep editing'));
    expect(screen.queryByText('Discard')).toBeNull();
    expect(repeat).not.toHaveBeenCalled();

    await leave();
    await fireEvent.press(await screen.findByText('Discard'));
    expect(repeat).toHaveBeenCalledTimes(1);
    expect(guarded()).toBe(false);
  });

  test('sets the insurer aside when it becomes a passport', async () => {
    await open(policy);
    await fireEvent.press(await screen.findByText('Passport or ID'));
    expect(screen.queryByDisplayValue('My insurer')).toBeNull();
    expect(screen.getByText(/^Not saved with this type: Insurer\./)).toBeTruthy();
    await fireEvent.press(screen.getByText('Travel insurance'));
    expect(screen.getByDisplayValue('My insurer')).toBeTruthy();
  });
});

test('Some people lists the other members to choose from', async () => {
  const noa = { __typename: 'User' as const, id: 'user-2', name: 'Noa', email: 'noa@example.com' };
  await renderScreen(<PrivateDocumentForm document={policy} onDone={() => {}} />, {
    inTrip: true,
    context: {
      ...tripContext,
      trip: {
        ...trip,
        members: [...trip.members, { __typename: 'TripMember', role: 'EDITOR', user: noa }],
      },
    },
  });
  expect(screen.queryByText('Noa')).toBeNull();
  await fireEvent.press(await screen.findByText('Some people'));
  expect(screen.getByText('Noa')).toBeTruthy();
  expect(screen.queryByText('Maya Cohen')).toBeNull();
});

test('takes nothing more while it saves', async () => {
  await open(policy, [
    {
      request: { query: UpdatePrivateDocumentDocument, variables: () => true },
      delay: Infinity,
      result: { data: null },
    },
  ]);
  const insurer = await screen.findByDisplayValue('My insurer');
  await fireEvent.changeText(insurer, 'Another');
  expect(screen.getByTestId('document-fields').props.pointerEvents).toBe('auto');
  await fireEvent.press(screen.getByText('Save'));
  expect(
    screen.getByTestId('document-fields', { includeHiddenElements: true }).props.pointerEvents,
  ).toBe('none');
});

test('warns about a phone without a country code', async () => {
  await open({ ...policy, phone: '03-555-0143' });
  expect(await screen.findByText(/^No country code/)).toBeTruthy();
});

describe('Filling in a private document from its file', () => {
  beforeEach(() => {
    read.mockReset();
  });

  test('fills the empty fields, and asks the AI only after agreeing', async () => {
    read.mockResolvedValueOnce(reading);
    await open(policy);
    await fireEvent.press(await screen.findByText('Fill in from this file'));
    expect(await screen.findByDisplayValue('ETC-1')).toBeTruthy();
    expect(screen.getByDisplayValue('My insurer')).toBeTruthy();
    expect(read).toHaveBeenCalledWith(trip.id, { fileId: 'file-1' }, false);

    await fireEvent.press(screen.getByText('Let AI read it'));
    expect(await screen.findByText('Let AI read this file?')).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValueOnce({ ...reading, phone: '+1 202 555 0143' });
    await fireEvent.press(screen.getByText('Send to AI'));
    expect(await screen.findByDisplayValue('+1 202 555 0143')).toBeTruthy();
    expect(read).toHaveBeenLastCalledWith(trip.id, { fileId: 'file-1' }, true);
  });

  test('says why when the file can’t be read', async () => {
    read.mockRejectedValueOnce(new FileError('Files can be up to 15 MB.'));
    await open(policy);
    await fireEvent.press(await screen.findByText('Fill in from this file'));
    expect(await screen.findByText('Files can be up to 15 MB.')).toBeTruthy();
  });

  test('drops the answer when the type changes meanwhile', async () => {
    let answer: (r: typeof reading) => void = () => {};
    read.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await open(policy);
    await fireEvent.press(await screen.findByText('Fill in from this file'));
    await fireEvent.press(screen.getByText('Passport or ID'));
    await act(async () => answer(reading));
    expect(screen.queryByDisplayValue('ETC-1')).toBeNull();
  });

  // The form is 500 high from 100 down, scrolled by 400.
  test.each([
    ['above the screen', 40, 316],
    ['below the screen', 580, 484],
    ['in view', 200, null],
  ])('a result %s is brought into view', async (_where, y, to) => {
    type Measure = (done: (x: number, y: number, w: number, h: number) => void) => void;
    const measured = View.prototype as unknown as { measureInWindow: Measure };
    const { scrollTo, getNativeScrollRef } = Reflect.construct(ScrollView, [{}]) as unknown as {
      scrollTo: jest.Mock;
      getNativeScrollRef: jest.Mock;
    };
    scrollTo.mockClear();
    getNativeScrollRef.mockReturnValue({
      measureInWindow: ((done) => done(0, 100, 390, 500)) as Measure,
    });
    const spy = jest
      .spyOn(measured, 'measureInWindow')
      .mockImplementation((done) => done(0, y, 390, 80));
    read.mockResolvedValueOnce(reading);
    await open(policy);
    await fireEvent.scroll(await screen.findByTestId('document-form'), {
      nativeEvent: { contentOffset: { x: 0, y: 400 } },
    });
    await fireEvent.press(screen.getByText('Fill in from this file'));
    await fireEvent(await screen.findByTestId('document-fill'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 80 } },
    });
    if (to === null) expect(scrollTo).not.toHaveBeenCalled();
    else expect(scrollTo).toHaveBeenLastCalledWith({ y: to, animated: false });
    spy.mockRestore();
  });

  test('is offered for insurance only', async () => {
    await open({ ...policy, type: 'PASSPORT' });
    expect(await screen.findByText('policy.pdf')).toBeTruthy();
    expect(screen.queryByText('Fill in from this file')).toBeNull();
  });
});
