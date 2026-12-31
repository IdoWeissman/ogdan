import { describe, expect, it, vi } from 'vitest';
import { demoAi, readPolicy } from '../src/documents/read.js';
import { detailsFromAi } from '../src/documents/insuranceAi.js';
import { makePdf } from './fixtures/makePdf.js';

const EMPTY = { value: '', quote: '' };
const answer = (fields: Record<string, { value: string; quote: string }>) => ({
  issuer: EMPTY,
  number: EMPTY,
  phone: EMPTY,
  validFrom: EMPTY,
  validUntil: EMPTY,
  ...fields,
});
const says = (value: unknown) =>
  Response.json({
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'm',
    stop_reason: 'end_turn',
    usage: { input_tokens: 1, output_tokens: 1 },
    content: [{ type: 'text', text: JSON.stringify(value) }],
  });
const aiWith = (...answers: (() => Response)[]) => {
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => answers.shift()!());
  // how long a PDF is gets asked first
  const api = async (url: unknown, init?: RequestInit) =>
    String(url).endsWith('/count_tokens') ? Response.json({ input_tokens: 1 }) : fetch(url, init);
  return {
    fetch,
    ai: {
      apiKey: 'k',
      allow: async () => true,
      model: 'first',
      escalationModel: 'second',
      fetch: api as never,
    },
  };
};
const trip = { startDate: '2026-12-26', endDate: '2026-12-31' };
const policy = makePdf([
  'Insurer: Example Cover',
  'Policy number: ETC-2047-7781',
  'If you need help, ring +1 202 555 0143',
  'You are covered 26 December 2026 through 1 January 2027',
]);

describe('readPolicy', () => {
  it('has a prepared answer for a PDF where there is no key', async () => {
    const ai = { ...demoAi, allow: async () => true };
    const r = await readPolicy(makePdf(['Insurer: Example Cover']), 'PDF', { ai, ask: true, trip });
    expect(r).toMatchObject({ phone: '+1 202 555 0143' });
  });

  it('sends nothing to the AI unless asked to', async () => {
    const { ai, fetch } = aiWith();
    const r = await readPolicy(policy, 'PDF', { ai, ask: false, trip });
    expect(r).toMatchObject({ issuer: 'Example Cover', phone: null, canAskAi: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says the AI is no option when it is off', async () => {
    expect(await readPolicy(policy, 'PDF', { ai: null, ask: false, trip })).toMatchObject({
      canAskAi: false,
    });
  });

  it("adds the AI's answer, and marks what the file doesn't say", async () => {
    const { ai, fetch } = aiWith(() =>
      says(
        answer({
          phone: { value: '+1 202 555 0143', quote: 'ring +1 202 555 0143' },
          validFrom: { value: '2026-12-26', quote: '26 December 2026' },
          validUntil: { value: '2027-01-02', quote: '1 January 2027' },
        }),
      ),
    );
    expect(await readPolicy(policy, 'PDF', { ai, ask: true, trip })).toEqual({
      issuer: 'Example Cover',
      number: 'ETC-2047-7781',
      phone: '+1 202 555 0143',
      validFrom: '2026-12-26',
      validUntil: '2027-01-02',
      // The rules' insurer and number, which the AI left out, need a look too.
      toCheck: ['validUntil', 'issuer', 'number'],
      canAskAi: true,
      tooLargeForAi: false,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('asks the stronger model when the first finds nothing', async () => {
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const { ai, fetch } = aiWith(
      () => says(answer({})),
      () => says(answer({ number: { value: 'ETC-1', quote: 'ETC-1' } })),
    );
    const r = await readPolicy(photo, 'IMAGE', { ai, ask: true, trip });
    // A photo has no text to look the answer up in.
    expect(r).toMatchObject({ number: 'ETC-1', toCheck: ['number'] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('is null when the AI fails', async () => {
    const { ai } = aiWith(
      ...Array.from({ length: 4 }, () => () => new Response('{}', { status: 400 })),
    );
    expect(await readPolicy(policy, 'PDF', { ai, ask: true, trip })).toBeNull();
  });

  it('says when a photo is too large for the AI', async () => {
    const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(6 * 1024 * 1024)]);
    const { ai } = aiWith();
    expect(await readPolicy(photo, 'IMAGE', { ai, ask: false, trip })).toMatchObject({
      canAskAi: false,
      tooLargeForAi: true,
    });
  });

  it('never logs what the AI answered', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = () =>
      Response.json({
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'm',
        stop_reason: 'end_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: 'text', text: 'Dana Levi' }],
      });
    const { ai } = aiWith(broken, broken);
    await readPolicy(policy, 'PDF', { ai, ask: true, trip });
    expect(log.mock.calls.flat().join()).not.toContain('Dana');
    log.mockRestore();
  });

  it('reads nothing, without failing, from a broken PDF', async () => {
    const r = await readPolicy(Buffer.from('%PDF-1.4\n%%EOF'), 'PDF', {
      ai: null,
      ask: false,
      trip,
    });
    expect(r).toMatchObject({ issuer: null, number: null, phone: null });
  });
});

describe('detailsFromAi', () => {
  it('drops values that are no phone, date or number', () => {
    const r = detailsFromAi(
      answer({
        phone: { value: 'see page 2', quote: 'see page 2' },
        validFrom: { value: '2027-02-30', quote: '' },
        number: { value: 'unknown', quote: '' },
      }),
      'see page 2',
    );
    expect(r).toMatchObject({ phone: null, validFrom: null, number: null, toCheck: [] });
  });
  it('marks a phone or number its own words don’t prove', () => {
    const text = 'Claims: +44 20 7946 0009. Emergency: +44 20 7946 0000. ID number 012345678';
    const check = (field: string, value: string, quote: string) =>
      detailsFromAi(answer({ [field]: { value, quote } }), text)?.toCheck;
    expect(check('phone', '+44 20 7946 0000', 'Emergency: +44 20 7946 0000')).toEqual([]);
    expect(check('phone', '+1 20 7946 0000', 'Emergency: +44 20 7946 0000')).toEqual(['phone']);
    expect(check('phone', '+44 20 7946 0009', 'Claims: +44 20 7946 0009')).toEqual(['phone']);
    expect(check('phone', '+44 20 7946 0009', 'Emergency: +44 20 7946 0009')).toEqual(['phone']);
    expect(check('number', '012345678', 'ID number 012345678')).toEqual(['number']);
  });
  it('drops dates that run backwards', () => {
    const r = detailsFromAi(
      answer({
        validFrom: { value: '2027-02-10', quote: '' },
        validUntil: { value: '2027-02-01', quote: '' },
      }),
      null,
    );
    expect(r).toMatchObject({ validFrom: null, validUntil: null, toCheck: [] });
  });
});
