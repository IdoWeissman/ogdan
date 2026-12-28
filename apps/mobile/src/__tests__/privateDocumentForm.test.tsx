import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { PrivateDocumentForm } from '../components/PrivateDocumentForm';
import { FileError } from '../lib/errors';
import { readDocumentFile } from '../lib/importer';
import type { PrivateDocumentFull } from '../lib/documentQueries';
import { renderScreen, trip } from './render';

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

const open = (document: PrivateDocumentFull) =>
  renderScreen(<PrivateDocumentForm document={document} onDone={() => {}} />, {
    inTrip: true,
    mocks: [],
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

  test('is offered for insurance only', async () => {
    await open({ ...policy, type: 'PASSPORT' });
    expect(await screen.findByText('policy.pdf')).toBeTruthy();
    expect(screen.queryByText('Fill in from this file')).toBeNull();
  });
});
