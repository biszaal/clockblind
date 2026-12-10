import {
  cardErrorLine,
  cardTagline,
  challengeLine,
  formatShareDate,
  missLine,
  partyShareText,
  resultShareText,
  verdictLine,
} from '@/share/cardText';
import { scoreRound } from '@/timing';

describe('cardErrorLine', () => {
  it('says how far off and which way, against the target', () => {
    expect(cardErrorLine(scoreRound(8410, 8370))).toBe('+0.04 s late on 8.37');
    expect(cardErrorLine(scoreRound(9940, 10000))).toBe('−0.06 s early on 10.00');
  });

  it('calls a displayed match dead on', () => {
    expect(cardErrorLine(scoreRound(10009, 10000))).toBe('Dead on 10.00');
  });
});

describe('cardTagline', () => {
  it('challenges the viewer in the mode that was played', () => {
    expect(cardTagline('blind', 10000)).toBe('Can you stop 10.00 without looking?');
    expect(cardTagline('peek', 5000)).toBe('Can you stop 5.00 after a 3 s peek?');
    expect(cardTagline('visible', 15000)).toBe('Can you stop at exactly 15.00?');
  });
});

describe('challenge and score lines', () => {
  it('states the classic challenge', () => {
    expect(challengeLine('blind', 10000)).toBe('Stop it on exactly 10.00. Blind.');
    expect(challengeLine('peek', 5000)).toBe('Stop it on exactly 5.00. Peek.');
  });

  it('prints the displayed miss in milliseconds', () => {
    expect(missLine(scoreRound(10040, 10000))).toBe('+40 ms');
    expect(missLine(scoreRound(9940, 10000))).toBe('−60 ms');
    expect(missLine(scoreRound(10009, 10000))).toBe('0 ms');
  });

  it('keeps the verdict short', () => {
    expect(verdictLine(scoreRound(10009, 10000))).toBe('Dead on.');
    expect(verdictLine(scoreRound(10040, 10000))).toBe('Late. Excellent.');
    expect(verdictLine(scoreRound(9700, 10000))).toBe('Early. Off.');
  });
});

describe('share text', () => {
  const date = new Date('2026-12-10T15:00:00.000Z');

  it('formats the UTC date in day month year order', () => {
    expect(formatShareDate(date)).toBe('10 Dec 2026');
  });

  it('includes the challenge, the score and the daily number, and skips an empty store link', () => {
    const text = resultShareText({
      score: scoreRound(10040, 10000),
      visibility: 'blind',
      dailyNumber: 12,
      practice: false,
      date,
      storeUrl: '',
    });
    expect(text).toBe(
      ['Clockblind', 'Stop it on exactly 10.00. Blind.', '10.04 on 10.00. +40 ms. Late. Excellent.', 'Daily #12 · 10 Dec 2026'].join(
        '\n',
      ),
    );
    expect(text).not.toContain('http');
  });

  it('marks practice and prints a store link only when one is set', () => {
    const text = resultShareText({
      score: scoreRound(10000, 10000),
      visibility: 'blind',
      dailyNumber: 3,
      practice: true,
      date,
      storeUrl: ' https://example.com/clockblind ',
    });
    expect(text).toContain('Daily #3 · Practice · 10 Dec 2026');
    expect(text.endsWith('https://example.com/clockblind')).toBe(true);
    expect(text).toContain('Dead on.');
  });

  it('lists a party without a store link when the constant is empty', () => {
    const text = partyShareText({
      ranked: [
        { name: 'Asha', elapsedMs: 10040, errorMs: 40, place: 1 },
        { name: 'Bikram', elapsedMs: null, errorMs: null, place: null },
      ],
      targetMs: 10000,
      visibility: 'blind',
      date,
      storeUrl: '   ',
    });
    expect(text).toContain('1. Asha. 10.04. +0.040 s');
    expect(text).toContain('Bikram. No time');
    expect(text).not.toContain('http');
  });
});
