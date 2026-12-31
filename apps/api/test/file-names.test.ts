import { describe, expect, it } from 'vitest';
import { sniff } from '../src/bookings/parse/index.js';
import { loadEnv } from '../src/config.js';
import { contentDisposition, safeFileName } from '../src/fileNames.js';
import { createStorage } from '../src/storage.js';

const EML = 'message/rfc822';
const PDF = 'application/pdf';

describe('the name of an uploaded file', () => {
  it('ends the way its real type does', () => {
    expect(safeFileName('ticket.bat', EML)).toBe('ticket.bat.eml');
    expect(safeFileName('ticket', PDF)).toBe('ticket.pdf');
    expect(safeFileName('Policy no.4521', PDF)).toBe('Policy no.4521.pdf');
    expect(safeFileName('photo.png', 'image/jpeg')).toBe('photo.jpg');
    expect(safeFileName('stay.eml', 'application/vnd.ms-outlook')).toBe('stay.msg');
    // Windows drops dots and spaces at the end, so what comes before them is the real ending.
    expect(safeFileName('ticket.bat. .', EML)).toBe('ticket.bat.eml');
  });

  it('keeps a name that is right already', () => {
    expect(safeFileName('פוליסה.pdf', PDF)).toBe('פוליסה.pdf');
    expect(safeFileName('IMG_2041.JPEG', 'image/jpeg')).toBe('IMG_2041.JPEG');
  });

  it('drops invisible characters that change how it reads', () => {
    expect(safeFileName('ticket\u202Efdp.bat', EML)).toBe('ticketfdp.bat.eml');
    expect(safeFileName('a\u200B\u2066b\uFEFF.pdf', PDF)).toBe('ab.pdf');
    expect(safeFileName('a\u3164\u180E\u0085.pdf', PDF)).toBe('a.pdf');
    expect(safeFileName('می\u200Cروم.pdf', PDF)).toBe('می\u200Cروم.pdf');
  });

  it('keeps the ending of a long name, and never half a character', () => {
    const long = safeFileName(`${'😀'.repeat(200)}.bat`, PDF);
    expect(long).toMatch(/😀\.pdf$/u);
    expect(long.length).toBeLessThanOrEqual(120);
    expect(() => encodeURIComponent(long)).not.toThrow();
  });

  it('leaves the ending of a type it does not know', () => {
    expect(safeFileName('notes.txt', 'text/plain')).toBe('notes.txt');
    expect(safeFileName('a.pdf', 'application/octet-stream')).toBe('a.pdf');
  });

  it('is never only an ending', () => {
    expect(safeFileName('', PDF)).toBe('document.pdf');
    expect(safeFileName('.pdf', PDF)).toBe('document.pdf');
  });
});

describe('how a stored file is sent', () => {
  it('shows PDFs and pictures, and downloads emails', () => {
    expect(contentDisposition('a.pdf', PDF)).toBe("inline; filename*=UTF-8''a.pdf");
    expect(contentDisposition('a.png', 'image/png')).toMatch(/^inline;/);
    expect(contentDisposition('a.eml', EML)).toBe("attachment; filename*=UTF-8''a.eml");
  });

  it('does the same in the link to a booking’s file, also for a name saved before', async () => {
    const storage = createStorage(
      loadEnv({
        DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
        JWT_SECRET: 'x'.repeat(32),
        S3_ENDPOINT: 'http://localhost:9000',
        S3_ACCESS_KEY_ID: 'test',
        S3_SECRET_ACCESS_KEY: 'test',
      }),
    );
    const url = new URL(await storage.signedUrl('trips/1/x', 'ticket.bat', EML));
    expect(url.searchParams.get('response-content-disposition')).toBe(
      "attachment; filename*=UTF-8''ticket.bat.eml",
    );
  });
});

describe('telling an email from other text', () => {
  const kind = (text: string) => sniff(Buffer.from(text))?.kind ?? null;

  it('refuses a script or a page with a line that looks like an email’s', () => {
    expect(kind('@echo off\r\nREM\r\nDate: x\r\ncalc.exe\r\n')).toBeNull();
    expect(kind('<html>\nSubject: hi\n<script>1</script>')).toBeNull();
    expect(kind('Dear guest,\n\nFrom: Lisbon\n')).toBeNull();
    expect(kind('Note: read this\n\nFrom: Lisbon\n')).toBeNull();
  });

  it('accepts emails however they were saved', () => {
    expect(kind('Subject: Hi\n\nHello')).toBe('EMAIL');
    expect(kind('\uFEFF\r\nSubject: Hi\r\n\r\nHello')).toBe('EMAIL');
    expect(kind('From a@example.com Thu Dec 31 10:00:00 2026\nSubject: Hi\n\nHello')).toBe('EMAIL');
    expect(kind('1234      \nFrom: a@example.com\nSubject: Hi\n\nHello')).toBe('EMAIL');
    expect(kind('From a@example.com Thu\n>From b@example.com Thu\n\nSubject: Hi\n\nx')).toBe(
      'EMAIL',
    );
    expect(kind('Subject : Hi\nFrom: a@example.com\n\nHello')).toBe('EMAIL');
    expect(kind('MIME-Version: 1.0\nContent-Type: text/plain\n\nHello')).toBe('EMAIL');
    expect(kind('ARC-Seal: i=1; a=rsa\n b=abc\nReceived: by x\n\nHello')).toBe('EMAIL');
  });
});
