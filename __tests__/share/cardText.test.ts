import { cardErrorLine, cardTagline } from '@/share/cardText';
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
