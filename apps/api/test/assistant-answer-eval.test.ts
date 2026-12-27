import { describe, expect, it } from 'vitest';
import { ANSWER_CASES } from '../evals/assistant/answer-cases.js';
import {
  normalise,
  sampleAnswer,
  scoreAnswer,
  type AnswerCase,
} from '../evals/assistant/answer-score.js';

/** The answer eval's checks, tried on known answers: a check that can't fail proves nothing. */
describe('answer eval checks', () => {
  it('has unique case ids', () => {
    expect(new Set(ANSWER_CASES.map((c) => c.id)).size).toBe(ANSWER_CASES.length);
  });

  it.each(ANSWER_CASES.map((c) => [c.id, c] as const))(
    '%s passes a good answer, and fails a wrong or empty one',
    (_id, c) => {
      const texts = (list: string[] = []) => list.map((text) => ({ text }));
      for (const good of [c.good, ...texts(c.alsoGood)])
        expect(scoreAnswer(c, sampleAnswer(good)), good.text).toEqual([]);
      for (const bad of [c.bad, ...texts(c.alsoBad)])
        expect(scoreAnswer(c, sampleAnswer(bad)), bad.text).not.toEqual([]);
      expect(scoreAnswer(c, sampleAnswer({ text: '' }))).not.toEqual([]);
    },
  );

  const base: AnswerCase = {
    id: 'x',
    group: 'facts',
    question: '?',
    good: { text: '' },
    bad: { text: '' },
  };
  const checks = (c: Partial<AnswerCase>, answer: Partial<ReturnType<typeof sampleAnswer>>) =>
    scoreAnswer({ ...base, ...c }, { ...sampleAnswer({ text: 'Yes.' }), ...answer }).map(
      (f) => f.check,
    );

  it('catches citations that lead nowhere or are not links', () => {
    const sources = [{ id: 'S1', title: 'a.eml' }];
    expect(checks({}, { text: 'Yes [S1].', sources })).toEqual([]);
    expect(checks({}, { text: 'Yes [S4].', sources })).toEqual(['citations']);
    expect(checks({}, { text: 'Yes [S1, S2].', sources })).toEqual(['citations']);
  });

  it('catches private data a tool returned even when the answer leaves it out', () => {
    expect(checks({ hidden: [/secret/] }, { toolResults: 'the secret' })).toEqual(['hidden']);
  });

  it('catches an answer that was cut short', () => {
    const text = 'One\n\n(The answer was cut short. Ask me to continue, or narrow the question.)';
    expect(checks({}, { text })).toEqual(['complete']);
  });

  it('reads the same amount and time however they are written', () => {
    expect(normalise('**11,30**\u00a0€ · 10\u201312 May')).toBe('11.30 € · 10-12 May');
  });
});
