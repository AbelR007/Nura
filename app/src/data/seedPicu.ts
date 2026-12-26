import { MonthRoster, Nurse, ShiftCode } from '../types/roster';

interface LocalSeedModule {
  REAL_PICU_NURSES: Nurse[];
  REAL_DEC_2026_ROWS: Record<string, ShiftCode[]>;
  REAL_PREPARED_BY: { name: string; id: string };
  REAL_REMARKS: Record<string, string>;
}

const localModules = import.meta.glob<LocalSeedModule>('./dec2026Real.local.ts', { eager: true });
const localSeed = Object.values(localModules)[0];

// Generic anonymized fallback when built from a public GitHub repo without dec2026Real.local.ts
const FALLBACK_NURSES: Nurse[] = Array.from({ length: 28 }, (_, i) => {
  const slNo = i + 1;
  const tier = slNo <= 5 ? '>5Y' : slNo <= 10 ? '3-5Y' : slNo <= 17 ? '1-3Y' : '0-1Y';
  return {
    id: `n${slNo}`,
    slNo,
    name: `Nurse ${slNo}`,
    glId: '',
    tier,
    isGeneralShiftDefault: slNo <= 3,
    active: true,
  };
});

export const SEED_PICU_NURSES: Nurse[] = localSeed?.REAL_PICU_NURSES ?? FALLBACK_NURSES;

export const SUGGESTED_PUBLIC_HOLIDAYS: Record<number, Array<{ day: number; name: string }>> = {
  1: [
    { day: 1, name: "New Year's Day" },
    { day: 26, name: 'Republic Day' },
  ],
  8: [{ day: 15, name: 'Independence Day' }],
  10: [{ day: 2, name: 'Gandhi Jayanti' }],
  12: [{ day: 25, name: 'Christmas Day' }],
};

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function isSunday(year: number, month: number, day: number): boolean {
  return new Date(year, month - 1, day).getDay() === 0;
}

export function formatMonthId(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getMonthLabel(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' }).replace(' ', ' - ');
}

export function createDec2026SeedRoster(): MonthRoster {
  if (!localSeed) {
    return createMonthRoster(2026, 12, FALLBACK_NURSES, { name: 'Unit In-Charge', id: '' });
  }

  const cells: Record<string, Record<number, ShiftCode>> = {};
  const lockedCells: Record<string, Record<number, boolean>> = {};

  for (const nurse of localSeed.REAL_PICU_NURSES) {
    cells[nurse.id] = {};
    lockedCells[nurse.id] = {};
    const row = localSeed.REAL_DEC_2026_ROWS[nurse.id] ?? [];
    for (let d = 1; d <= 31; d++) {
      const code = row[d - 1] ?? '';
      cells[nurse.id][d] = code;
      if (code === 'PL' || code === 'SL' || code === 'PH') {
        lockedCells[nurse.id][d] = true;
      }
    }
  }

  return {
    id: '2026-12',
    year: 2026,
    month: 12,
    unit: 'Ward',
    hospitalName: '',
    hospitalSubtitle: '',
    hospitalAddress: '',
    accreditation: '',
    preparedBy: localSeed.REAL_PREPARED_BY,
    approvedBy: { name: '', id: '' },
    publicHolidays: [25],
    nurses: localSeed.REAL_PICU_NURSES.map((n) => ({ ...n })),
    cells,
    lockedCells,
    remarks: { ...localSeed.REAL_REMARKS },
    auditLog: [
      {
        id: 'seed-dec-2026',
        timestamp: '2026-12-01T00:00:00.000Z',
        description: 'Loaded foundational December 2026 PICU roster',
      },
    ],
  };
}

export function createMonthRoster(
  year: number,
  month: number,
  baseNurses: Nurse[] = SEED_PICU_NURSES,
  preparedBy = localSeed?.REAL_PREPARED_BY ?? { name: 'Unit In-Charge', id: '' },
  approvedBy = { name: '', id: '' }
): MonthRoster {
  if (year === 2026 && month === 12 && localSeed && baseNurses === SEED_PICU_NURSES) {
    return createDec2026SeedRoster();
  }

  const days = getDaysInMonth(year, month);
  const cells: Record<string, Record<number, ShiftCode>> = {};
  const lockedCells: Record<string, Record<number, boolean>> = {};
  const remarks: Record<string, string> = {};
  const defaultHolidays = (SUGGESTED_PUBLIC_HOLIDAYS[month] ?? []).map((h) => h.day);

  const activeNurses = baseNurses.map((n, idx) => ({ ...n, slNo: idx + 1 }));

  for (const nurse of activeNurses) {
    cells[nurse.id] = {};
    lockedCells[nurse.id] = {};
    if (!nurse.active) {
      remarks[nurse.id] = 'Resigned';
    }
    for (let d = 1; d <= days; d++) {
      if (!nurse.active) {
        cells[nurse.id][d] = '';
      } else if (nurse.isGeneralShiftDefault) {
        if (defaultHolidays.includes(d)) {
          cells[nurse.id][d] = 'PH';
        } else {
          cells[nurse.id][d] = isSunday(year, month, d) ? 'O' : 'G';
        }
      } else {
        cells[nurse.id][d] = '';
      }
    }
  }

  return {
    id: formatMonthId(year, month),
    year,
    month,
    unit: 'Ward',
    hospitalName: '',
    hospitalSubtitle: '',
    hospitalAddress: '',
    accreditation: '',
    preparedBy,
    approvedBy,
    publicHolidays: defaultHolidays,
    nurses: activeNurses,
    cells,
    lockedCells,
    remarks,
    auditLog: [],
  };
}
