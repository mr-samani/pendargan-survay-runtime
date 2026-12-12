import { describe, expect, it } from 'vitest';
import { cleanUpLegacyFormula, normalizeVoteFormulaSource, normalizeVoteStrictEquality, sanitizeLegacyFormula } from './legacy-formula-normalizer';

describe('source-aligned legacy formula normalizer', () => {
  it('removes archived unsafe statement and browser-global tokens outside quoted literals', () => {
    const sanitized = sanitizeLegacyFormula('window.alert("keep window alert") ; eval(@Q1.Text)');
    expect(sanitized).not.toContain('window.alert');
    expect(sanitized).not.toContain('eval(');
    expect(sanitized).toContain("'keep window alert'");
  });

  it('preserves dynamic-data placeholders and quoted keywords', () => {
    const normalized = cleanUpLegacyFormula('{{Qx.Record.Data.price}} == "function window"');
    expect(normalized).toContain('{{Qx.Record.Data.price}}');
    expect(normalized).toContain('"function window"');
  });

  it('normalizes comparison and boolean operators using the archived whitespace contract', () => {
    const normalized = cleanUpLegacyFormula('@Q1.Number>=10&&@Q2.Number<20||[%Amount%]==0');
    expect(normalized).toContain('>='); 
    expect(normalized).toContain('&&');
    expect(normalized).toContain('||');
    expect(normalized).toContain('[%Amount%]');
    expect(normalized).toContain('==');
  });

  it('matches the archived normalized token string for a representative mixed expression', () => {
    expect(cleanUpLegacyFormula('@Q1.Number>=10&&@Q2.Number<20||[%Amount%]==0'))
      .toBe('  @Q1.Number >= 10 && @Q2.Number < 20 || [%Amount%] == 0  ');
  });

  it('keeps the legacy quoted-string conversion and normalizes surrounding spaces', () => {
    const normalized = cleanUpLegacyFormula('@Q1.Text=="hello world"');
    expect(normalized.trim()).toContain('"hello world"');
    expect(normalized.startsWith(' ')).toBe(true);
    expect(normalized.endsWith(' ')).toBe(true);
  });
  it('converts archived equality spellings to strict operators without touching strings or relational operators', () => {
    expect(normalizeVoteStrictEquality(
      'a == "b==c" && d != \'e!=f\' && x >= 1 && y <= 2 && z === 3 && !ready',
    )).toBe(
      'a === "b==c" && d !== \'e!=f\' && x >= 1 && y <= 2 && z === 3 && !ready',
    );
  });

  it('converts a legacy single equals token but preserves escaped quote contents', () => {
    expect(normalizeVoteStrictEquality(String.raw`value = "a\"==b"`))
      .toBe(String.raw`value === "a\"==b"`);
  });
  it('strips the archived math namespace only outside quoted literals and enforces strict equality', () => {
    expect(normalizeVoteFormulaSource(
      'Math.random(10, "math.random") == math.max(1, 2) && customer.math.value == 1 && label === "math.max"',
    )).toBe(
      'random(10, "math.random") === max(1, 2) && customer.math.value === 1 && label === "math.max"',
    );
  });
});
