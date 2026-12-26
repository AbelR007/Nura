import { describe, expect, it } from 'vitest';
import { createDec2026SeedRoster, createMonthRoster, getDaysInMonth } from '../data/seedPicu';
import { DEFAULT_RULES, ShiftCode } from '../types/roster';
import { generateDraftRoster } from './scheduler';
import { computeDailyCounts, validateRoster } from './validator';
import { findRepairOptions, applyRepairOption } from './repair';

describe('PICU Duty Roster Scheduler & Repair Engine', () => {
  it('loads exact December 2026 foundational data including Ramdimpuii ongoing nights', () => {
    const dec = createDec2026SeedRoster();
    // Ramdimpuii (n4) ends Dec 27-31 on N, N, N, N, N
    expect([27, 28, 29, 30, 31].map((d) => dec.cells['n4'][d])).toEqual(['N', 'N', 'N', 'N', 'N']);
    // Jaya Roy (n1) has PH on Dec 25 and O on Sundays
    expect(dec.cells['n1'][25]).toBe('PH');
    expect(dec.cells['n1'][27]).toBe('O');
  });

  it('carries over Dec 2026 ending nights into January 2027 properly', () => {
    const dec = createDec2026SeedRoster();
    const prevTail: Record<string, ShiftCode[]> = {};
    for (const n of dec.nurses) {
      prevTail[n.id] = [27, 28, 29, 30, 31].map((d) => dec.cells[n.id][d]);
    }

    const janBase = createMonthRoster(2027, 1);
    expect(janBase.publicHolidays).toEqual([1, 26]);

    const jan = generateDraftRoster(janBase, DEFAULT_RULES, { prevMonthTail: prevTail });
    // Ramdinhpuii (n4) did 5 N's Dec 27-31 -> Jan 1 and Jan 2 MUST be O
    expect(jan.cells['n4'][1]).toBe('O');
    expect(jan.cells['n4'][2]).toBe('O');
    // Dana Devi (n7) did 4 N's Dec 28-31 -> Jan 1 MUST be O
    expect(jan.cells['n7'][1]).toBe('O');
    // A. Jayashree Devi (n13) did 2 N's Dec 30-31 -> Jan 1-2 finish N block, Jan 3 is O
    expect(jan.cells['n13'][1]).toBe('N');
    expect(jan.cells['n13'][2]).toBe('N');
    expect(jan.cells['n13'][3]).toBe('O');

    const violations = validateRoster(jan, DEFAULT_RULES, prevTail);
    const nToM = violations.filter((v) => v.message.includes('Morning right after a Night'));
    expect(nToM).toHaveLength(0);
    for (const v of violations) {
      expect(v.solution.length).toBeGreaterThan(5);
    }
  });

  it('generates a complete roster and finds Option B / Option C repair suggestions', () => {
    const base = createMonthRoster(2027, 2);
    const generated = generateDraftRoster(base, DEFAULT_RULES);
    const days = getDaysInMonth(2027, 2);
    expect(days).toBe(28);

    const counts = computeDailyCounts(generated);
    expect(counts).toHaveLength(28);
    for (const c of counts) {
      expect(c.M).toBeGreaterThanOrEqual(4);
      expect(c.E).toBeGreaterThanOrEqual(5);
      expect(c.N).toBeGreaterThanOrEqual(5);
    }

    const targetNurse = generated.nurses.find((n) => n.active && generated.cells[n.id][15] === 'M');
    expect(targetNurse).toBeDefined();

    if (targetNurse) {
      generated.cells[targetNurse.id][15] = 'SL';
      const options = findRepairOptions(generated, DEFAULT_RULES, targetNurse.id, 15, 'M');
      expect(options.length).toBeGreaterThan(0);

      const repaired = applyRepairOption(generated, options[0]);
      expect(repaired.auditLog.length).toBeGreaterThan(generated.auditLog.length);
    }
  });
});
