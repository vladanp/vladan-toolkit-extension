import { describe, expect, it } from 'vitest';
import { promotedLabel, suggestedLabel } from './detector';

describe('LinkedIn feed labels', () => {
  it.each([
    'Promoted',
    'Promoted by Acme',
    'Promoted • Partnership with Acme',
    'Gesponsert',
    'Gesponsert von Acme',
    'Sponsorisé par Acme',
    'Promocionado por Acme',
    'Promovisano',
    'Sponzorisano',
    'Promowane',
    'Gepromoot',
    'Tanıtılan',
    'Marknadsfört',
    'Propagováno',
    '프로모션',
  ])('recognizes promoted label "%s"', (label) => {
    expect(promotedLabel.test(label)).toBe(true);
  });

  it.each(['Promoted to VP!', 'Promoted Solutions Inc.'])('ignores non ad text "%s"', (text) => {
    expect(promotedLabel.test(text)).toBe(false);
  });

  it.each([
    'Suggested',
    'Recommended for you',
    'Predloženo',
    'Preporučeno za vas',
    'Polecane',
    'Aanbevolen',
    'Önerilen',
    'Föreslaget',
    'Doporučeno',
    '추천',
  ])('recognizes suggested label "%s"', (label) => {
    expect(suggestedLabel.test(label)).toBe(true);
  });
});
