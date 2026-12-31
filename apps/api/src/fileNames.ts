/** An Outlook message saved as `.msg`. */
export const MSG_MIME = 'application/vnd.ms-outlook';

interface FileType {
  /** How its files may end; the first is what we add. */
  endings: string[];
  /** A browser may show it in its own window; the rest is downloaded. */
  shown: boolean;
}
const TYPES: Record<string, FileType> = {
  'application/pdf': { endings: ['.pdf'], shown: true },
  'image/png': { endings: ['.png'], shown: true },
  'image/jpeg': { endings: ['.jpg', '.jpeg'], shown: true },
  'message/rfc822': { endings: ['.eml'], shown: false },
  [MSG_MIME]: { endings: ['.msg'], shown: false },
};
const ANY_ENDING = Object.values(TYPES).flatMap((t) => t.endings);
const MAX_NAME = 120;

/**
 * Characters nobody sees, and the ones that turn text around: they make ".bat" read as ".pdf". The
 * two joiners stay, because Persian and some emoji are written with them.
 */
const INVISIBLE =
  /(?![\u200C\u200D])\p{Cf}|\u034F|[\u007F-\u009F\u115F\u1160\u2028\u2029\u2800\u3164\uFFA0]/gu;

/** Cuts to a length without leaving half a character. */
const cut = (text: string, length: number) => text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');

/**
 * A readable, path-safe file name that ends the way its detected type does, so that a computer
 * opens it as that: a script that passed as an email is saved as an email.
 */
export function safeFileName(name: string, mimeType: string): string {
  const clean = name
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    // eslint-disable-next-line no-control-regex -- control characters are exactly what we strip
    .replace(/[/\\?%*:|"<>\u0000-\u001f]/g, '_')
    // Windows drops these at the end, which would uncover another ending.
    .replace(/[. ]+$/, '');
  const written = ANY_ENDING.find((e) => clean.toLowerCase().endsWith(e));
  const base = (written ? clean.slice(0, -written.length) : clean).replace(/^\.+/, '');
  const endings = TYPES[mimeType]?.endings ?? ANY_ENDING;
  const matchesType = written && endings.includes(written);
  const ending = matchesType ? clean.slice(-written.length) : (TYPES[mimeType]?.endings[0] ?? '');
  return (cut(base, MAX_NAME - ending.length) || 'document') + ending;
}

/** The Content-Disposition a stored file is sent with; names saved before are made safe too. */
export const contentDisposition = (fileName: string, mimeType: string) =>
  `${TYPES[mimeType]?.shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(safeFileName(fileName, mimeType))}`;
