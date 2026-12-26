import { describe, expect, it, vi } from 'vitest';
import { createMonthRoster, getDaysInMonth, SEED_PICU_NURSES } from '../data/seedPicu';
import { DEFAULT_RULES, Nurse } from '../types/roster';
import { generateDraftRoster } from './scheduler';
import { computeDailyCounts, isNurseActiveOnDay, validateRoster } from './validator';
import { applyRepairOption, findRepairOptions } from './repair';
import { parseBackupFile, saveState, loadState } from './storage';
import { exportRosterToExcel } from './exportExcel';

describe('Nura Comprehensive Unit & Integration Suite', () => {
  it('handles 28, 29 (leap year), 30, and 31-day months cleanly', () => {
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 4)).toBe(30);
    expect(getDaysInMonth(2026, 12)).toBe(31);

    for (const [y, m] of [
      [2026, 2],
      [2024, 2],
      [2026, 4],
      [2027, 1],
    ] as const) {
      const base = createMonthRoster(y, m);
      const gen = generateDraftRoster(base, DEFAULT_RULES);
      const counts = computeDailyCounts(gen);
      expect(counts).toHaveLength(getDaysInMonth(y, m));

      const violations = validateRoster(gen, DEFAULT_RULES);
      const nToM = violations.filter((v) => v.id.startsWith('ntom-'));
      const maxN = violations.filter((v) => v.id.startsWith('max-n-'));
      expect(nToM).toHaveLength(0);
      expect(maxN).toHaveLength(0);
    }
  });

  it('respects resignedFromDay across scheduler, validator, and daily counts', () => {
    const nurses: Nurse[] = SEED_PICU_NURSES.map((n) =>
      n.id === 'n7' ? { ...n, active: true, resignedFromDay: 10 } : { ...n }
    );
    const base = createMonthRoster(2027, 3, nurses);
    const gen = generateDraftRoster(base, DEFAULT_RULES);

    expect(isNurseActiveOnDay(nurses.find((n) => n.id === 'n7')!, 9)).toBe(true);
    expect(isNurseActiveOnDay(nurses.find((n) => n.id === 'n7')!, 10)).toBe(false);

    for (let d = 10; d <= 31; d++) {
      expect(gen.cells['n7'][d]).toBe('');
    }
  });

  it('resets streak and prevShift on blank cells without false N->M or Day 0 warnings', () => {
    const nurses: Nurse[] = [
      { id: 't1', slNo: 1, name: 'Test Nurse', glId: '', tier: '3-5Y', isGeneralShiftDefault: false, active: true },
    ];
    const roster = createMonthRoster(2027, 1, nurses);
    roster.cells['t1'][1] = 'N';
    roster.cells['t1'][2] = '';
    roster.cells['t1'][3] = 'M';

    const violations = validateRoster(roster, DEFAULT_RULES, { t1: ['E', 'N', 'N'] });
    const falseNtoM = violations.filter((v) => v.id === 'ntom-t1-3');
    const dayZero = violations.filter((v) => v.day === 0);
    expect(falseNtoM).toHaveLength(0);
    expect(dayZero).toHaveLength(0);
  });

  it('handles 0 active nurses and all-G nurses without crashing', () => {
    const allG: Nurse[] = [
      { id: 'g1', slNo: 1, name: 'G1', glId: '', tier: '>5Y', isGeneralShiftDefault: true, active: true },
    ];
    const genG = generateDraftRoster(createMonthRoster(2027, 1, allG), DEFAULT_RULES);
    expect(genG.cells['g1'][4]).toBe('G');

    const noneActive: Nurse[] = [
      { id: 'x1', slNo: 1, name: 'X1', glId: '', tier: '>5Y', isGeneralShiftDefault: false, active: false },
    ];
    const genNone = generateDraftRoster(createMonthRoster(2027, 1, noneActive), DEFAULT_RULES);
    expect(genNone.cells['x1'][1]).toBe('');
  });

  it('Repair Mode never overwrites locked cells and respects prevMonthTail on Day 1', () => {
    const base = createMonthRoster(2027, 1);
    const gen = generateDraftRoster(base, DEFAULT_RULES);

    // Lock all O cells on Day 1 for rotating nurses except one, or lock a specific candidate
    const offNurse = gen.nurses.find((n) => n.active && gen.cells[n.id][1] === 'O');
    const mNurse = gen.nurses.find((n) => n.active && gen.cells[n.id][1] === 'M');
    expect(mNurse).toBeDefined();

    if (offNurse && mNurse) {
      gen.lockedCells[offNurse.id][1] = true;
      gen.cells[mNurse.id][1] = 'SL';
      const options = findRepairOptions(gen, DEFAULT_RULES, mNurse.id, 1, 'M', {
        [offNurse.id]: ['N', 'N', 'N', 'N'],
      });
      // Locked nurse must NOT be suggested
      const touchesLocked = options.some((o) => o.changes.some((c) => c.nurseId === offNurse.id && c.day === 1));
      expect(touchesLocked).toBe(false);

      if (options.length > 0) {
        const applied = applyRepairOption(gen, options[0]);
        expect(applied.auditLog.length).toBe(gen.auditLog.length + 1);
      }
    }
  });

  it('parseBackupFile validates structure and deep-merges partial rules', () => {
    expect(() => parseBackupFile('{"nurses": "bad"}')).toThrow();
    const valid = parseBackupFile(
      JSON.stringify({
        nurses: SEED_PICU_NURSES,
        rosters: { '2026-12': createMonthRoster(2026, 12) },
        rules: { nightRules: { maxConsecutive: 4 } },
      })
    );
    expect(valid.rules.nightRules.maxConsecutive).toBe(4);
    expect(valid.rules.staffing.M.min).toBe(DEFAULT_RULES.staffing.M.min);
  });

  it('storage saveState and loadState work via localStorage fallback', async () => {
    const store: Record<string, string> = {};
    const origLS = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {},
      key: () => null,
      length: 0,
    } as Storage;

    const ok = await saveState('test_key', { hello: 'nura' });
    expect(ok).toBe(true);
    const loaded = await loadState('test_key', { hello: '' });
    expect(loaded.hello).toBe('nura');
    globalThis.localStorage = origLS;
  });

  it('exportRosterToExcel handles long/special unit names and empty org fields without throwing', async () => {
    const roster = createMonthRoster(2027, 1);
    roster.unit = 'Pediatric/Intensive:Care*Unit?LongName12345';
    roster.hospitalName = '';
    roster.preparedBy = { name: '', id: '' };

    // Mock DOM anchor & URL methods in Node/Vitest environment
    const createObjSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const fakeAnchor = {
      href: '',
      download: '',
      click: vi.fn(),
    } as unknown as HTMLAnchorElement;
    const origDoc = globalThis.document;
    globalThis.document = {
      createElement: () => fakeAnchor,
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    } as unknown as Document;

    await expect(exportRosterToExcel(roster)).resolves.toBeUndefined();
    expect(fakeAnchor.click).toHaveBeenCalledTimes(1);
    expect(fakeAnchor.download).not.toContain('/');
    expect(fakeAnchor.download).not.toContain(':');

    globalThis.document = origDoc;
    createObjSpy.mockRestore();
    revokeSpy.mockRestore();
  });
});
