import { describe, expect, it } from 'vitest';
import { siteTrackingParams, trackingParams, trackingParamsRuleset } from './rules';

const { rules } = trackingParamsRuleset;

describe('tracking parameter rules', () => {
  it('lists each parameter once', () => {
    expect(new Set(trackingParams).size).toBe(trackingParams.length);
    expect(trackingParams).toEqual(expect.arrayContaining(['utm_source', 'fbclid', 'gclid']));
  });

  it('uses one global rule plus one higher priority rule per site group', () => {
    expect(rules).toHaveLength(1 + siteTrackingParams.length);
    const [globalRule, ...siteRules] = rules;
    expect(globalRule?.condition.urlFilter).toBe('?');
    expect(globalRule?.condition.requestDomains).toBeUndefined();
    expect(globalRule?.priority).toBe(1);
    for (const rule of siteRules) {
      expect(rule.condition.urlFilter).toBe('?');
      expect(rule.priority).toBe(2);
    }
  });

  it('removes every global parameter in one redirect', () => {
    for (const rule of rules) {
      expect(rule.action.type).toBe('redirect');
      if (rule.action.type !== 'redirect') continue;
      const removed = rule.action.redirect.transform?.queryTransform?.removeParams;
      expect(removed).toEqual(expect.arrayContaining(trackingParams));
    }
  });

  it('only strips site specific parameters on those sites', () => {
    for (const site of siteTrackingParams) {
      const rule = rules.find((r) => r.condition.requestDomains === site.domains);
      expect(rule?.action.type).toBe('redirect');
      const removed =
        rule?.action.type === 'redirect'
          ? rule.action.redirect.transform?.queryTransform?.removeParams
          : undefined;
      for (const param of site.params) {
        expect(trackingParams).not.toContain(param);
        expect(removed).toContain(param);
      }
    }
  });
});
