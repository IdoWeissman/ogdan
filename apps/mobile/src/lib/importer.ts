import { Platform } from 'react-native';
import { getLocale } from '../../../web/src/lib/i18n/locale';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { API_URL } from './config';
import { FileError, logRequestError } from './errors';
import { loadToken } from './session';
import {
  DocumentGone,
  FileRefused,
  refusesFile,
  uploadId,
  documentFilesPath,
  documentReadFields,
  documentReadPath,
  MAX_UPLOAD_BYTES,
  placesReadPath,
  readFields,
  type DocumentReading,
  type PlacesFound,
  type UploadResult,
} from './shared';

/** A file picked on the phone: a document, a photo or a camera shot. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  /** The web preview's File (pickers hand one over there; phones only have a uri). */
  file?: Blob;
}

/** Reading a long PDF (and asking the AI) can take a while; past this the upload gives up. */
const TIMEOUT_MS = 120_000;

/**
 * Sends the form with React Native's own XMLHttpRequest. Expo replaces `fetch`, and Expo's fetch
 * only sends Blob-like parts ("Unsupported FormDataPart implementation" for a `{ uri }` part);
 * reading the file through expo-file-system instead is refused in Expo Go ("Missing 'READ'
 * permission"). React Native's networking reads the picked file from its uri natively.
 */
function post(url: string, body: FormData, token: string | null, signal?: AbortSignal) {
  // With a signal, whoever sends it says when to give up: a large file on a slow line takes longer.
  const limit = signal ? 0 : TIMEOUT_MS;
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept-Language', getLocale());
    xhr.timeout = limit;
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error('Network request failed'));
    xhr.ontimeout = () => reject(new Error(`Timed out after ${TIMEOUT_MS / 1000}s`));
    // A file nobody waits for any more isn't sent on.
    signal?.addEventListener('abort', () => {
      xhr.abort();
      reject(new Error('Stopped'));
    });
    xhr.send(body);
  });
}

/**
 * Sends one file with the phone's session token and returns the server's JSON reply. In development
 * every failure is logged to the Expo terminal as `[ogdan] Upload … failed · API <url>`, like a
 * failed GraphQL request.
 */
async function sendFile<T>(
  path: string,
  f: PickedFile,
  fields: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  if (f.size && f.size > MAX_UPLOAD_BYTES) throw new FileError(messagesFor().bookingText.tooBig);
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  appendFile(body, f);
  const what = `Upload ${f.name} (${f.mimeType}${f.size ? `, ${f.size} bytes` : ''}, ${f.uri.split(':')[0]}:)`;
  return sendForm<T>(path, body, what, signal);
}

/** The web preview hands over a File; on a phone React Native sends the file at its uri. */
function appendFile(body: FormData, f: PickedFile) {
  if (Platform.OS === 'web' && f.file) body.append('file', f.file, f.name);
  else body.append('file', { uri: f.uri, name: f.name, type: f.mimeType } as unknown as Blob);
}

async function sendForm<T>(
  path: string,
  body: FormData,
  what: string,
  signal?: AbortSignal,
): Promise<T> {
  const token = await loadToken();
  let res: { status: number; text: string };
  try {
    res = await post(`${API_URL}${path}`, body, token, signal);
  } catch (err) {
    logRequestError(what, err);
    throw new FileError(messagesFor().common.unreachable, {
      cause: err,
    });
  }
  let json: Partial<T> & { error?: string } = {};
  try {
    json = JSON.parse(res.text) as typeof json;
  } catch {
    /* an empty or non-JSON reply: the status says what happened */
  }
  if (res.status < 200 || res.status >= 300) {
    logRequestError(what, new Error(`HTTP ${res.status}: ${json.error ?? 'no message'}`));
    const failed = new FileError(json.error ?? messagesFor().bookingText.uploadFailed);
    failed.status = res.status;
    throw failed;
  }
  return json as T;
}

/**
 * POST /api/trips/:tripId/attachments: the server stores the file privately and returns any
 * bookings it read from it (the web's uploadBookingFile, with a bearer token instead of the cookie).
 */
export const uploadBookingFile = (tripId: string, f: PickedFile) =>
  sendFile<UploadResult>(`/api/trips/${tripId}/attachments`, f);

/** Adds a file to a saved private document, which only stores it; returns the stored file's id. */
export async function uploadDocumentFile(
  documentId: string,
  f: PickedFile,
  signal?: AbortSignal,
): Promise<string> {
  try {
    return (
      await sendFile<{ id: string }>(documentFilesPath(documentId), f, { id: uploadId(f) }, signal)
    ).id;
  } catch (err) {
    if (err instanceof FileError && err.status === 404) throw new DocumentGone();
    if (err instanceof FileError && err.status && refusesFile(err.status))
      throw new FileRefused(err.message);
    throw err;
  }
}

/**
 * Reads the details in a file: one being added, or a saved one by its id. `ai` only after the
 * person agreed to send that file.
 */
export function readDocumentFile(
  tripId: string,
  source: PickedFile | { fileId: string },
  ai: boolean,
): Promise<DocumentReading> {
  const path = documentReadPath(tripId);
  const fields = documentReadFields(ai);
  if (!('fileId' in source)) return sendFile<DocumentReading>(path, source, fields);
  const body = new FormData();
  for (const [name, value] of Object.entries({ ...fields, fileId: source.fileId }))
    body.append(name, value);
  return sendForm<DocumentReading>(path, body, 'Read a saved document');
}

/** Finds the places in a text, a picture or both (the web's readPlaces). Nothing is stored. */
export function readPlacesIn(
  tripId: string,
  { text, picture, pressed }: { text: string; picture: PickedFile | null; pressed: boolean },
): Promise<PlacesFound> {
  const body = new FormData();
  for (const [name, value] of Object.entries(readFields(text, pressed))) body.append(name, value);
  if (picture) appendFile(body, picture);
  return sendForm<PlacesFound>(placesReadPath(tripId), body, 'Read places');
}
