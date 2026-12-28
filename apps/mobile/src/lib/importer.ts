import { Platform } from 'react-native';
import { getLocale } from '../../../web/src/lib/i18n/locale';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import { API_URL } from './config';
import { logRequestError } from './errors';
import { loadToken } from './session';
import { documentFilesPath, MAX_UPLOAD_BYTES, type UploadResult } from './shared';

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
function post(url: string, body: FormData, token: string | null) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept-Language', getLocale());
    xhr.timeout = TIMEOUT_MS;
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error('Network request failed'));
    xhr.ontimeout = () => reject(new Error(`Timed out after ${TIMEOUT_MS / 1000}s`));
    xhr.send(body);
  });
}

/**
 * Sends one file with the phone's session token and returns the server's JSON reply. In development
 * every failure is logged to the Expo terminal as `[ogdan] Upload … failed · API <url>`, like a
 * failed GraphQL request.
 */
async function sendFile<T>(path: string, f: PickedFile): Promise<T> {
  if (f.size && f.size > MAX_UPLOAD_BYTES) throw new Error(messagesFor().bookingText.tooBig);
  const body = new FormData();
  // The web preview hands over a File; on a phone React Native sends the file at its uri.
  if (Platform.OS === 'web' && f.file) body.append('file', f.file, f.name);
  else body.append('file', { uri: f.uri, name: f.name, type: f.mimeType } as unknown as Blob);
  const token = await loadToken();
  const what = `Upload ${f.name} (${f.mimeType}${f.size ? `, ${f.size} bytes` : ''}, ${f.uri.split(':')[0]}:)`;
  let res: { status: number; text: string };
  try {
    res = await post(`${API_URL}${path}`, body, token);
  } catch (err) {
    logRequestError(what, err);
    throw new Error(messagesFor().common.unreachable, {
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
    throw new Error(json.error ?? messagesFor().bookingText.uploadFailed);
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
export const uploadDocumentFile = async (documentId: string, f: PickedFile) =>
  (await sendFile<{ id: string }>(documentFilesPath(documentId), f)).id;
