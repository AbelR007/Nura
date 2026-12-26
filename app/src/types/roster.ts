export type WorkingShift = 'M' | 'E' | 'N' | 'G';
export type OffCode = 'O' | 'PH';
export type LeaveCode = 'PL' | 'SL' | 'ML' | 'A' | 'HD' | 'WL' | 'CO';
export type ShiftCode = WorkingShift | OffCode | LeaveCode | '';

export type ExperienceTier = '>5Y' | '3-5Y' | '1-3Y' | '0-1Y';

export const TIER_ORDER: ExperienceTier[] = ['>5Y', '3-5Y', '1-3Y', '0-1Y'];

export const TIER_LABELS: Record<ExperienceTier, string> = {
  '>5Y': '> 5 YEARS',
  '3-5Y': '3-5 YEARS',
  '1-3Y': '1-3 YEARS',
  '0-1Y': '0-1 YEAR',
};

export interface ShiftMeta {
  code: Exclude<ShiftCode, ''>;
  label: string;
  timing?: string;
  category: 'working' | 'off' | 'leave';
  colorClass: string;
  badgeBg: string;
  badgeText: string;
}

export const SHIFT_META: Record<Exclude<ShiftCode, ''>, ShiftMeta> = {
  M: {
    code: 'M',
    label: 'Morning',
    timing: '8:00 AM - 2:00 PM',
    category: 'working',
    colorClass: 'bg-sky-100 text-sky-900 border-sky-300',
    badgeBg: '#e0f2fe',
    badgeText: '#0c4a6e',
  },
  E: {
    code: 'E',
    label: 'Evening',
    timing: '2:00 PM - 8:00 PM',
    category: 'working',
    colorClass: 'bg-amber-100 text-amber-900 border-amber-300',
    badgeBg: '#fef3c7',
    badgeText: '#78350f',
  },
  N: {
    code: 'N',
    label: 'Night',
    timing: '8:00 PM - 8:00 AM',
    category: 'working',
    colorClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    badgeBg: '#e0e7ff',
    badgeText: '#312e81',
  },
  G: {
    code: 'G',
    label: 'General',
    timing: '8:00 AM - 4:30 PM',
    category: 'working',
    colorClass: 'bg-teal-100 text-teal-900 border-teal-300',
    badgeBg: '#ccfbf1',
    badgeText: '#134e4a',
  },
  O: {
    code: 'O',
    label: 'Off',
    category: 'off',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-300',
    badgeBg: '#f1f5f9',
    badgeText: '#334155',
  },
  PH: {
    code: 'PH',
    label: 'Public Holiday',
    category: 'off',
    colorClass: 'bg-rose-100 text-rose-800 border-rose-300',
    badgeBg: '#ffe4e6',
    badgeText: '#9f1239',
  },
  PL: {
    code: 'PL',
    label: 'Privileged Leave',
    category: 'leave',
    colorClass: 'bg-purple-100 text-purple-900 border-purple-300',
    badgeBg: '#f3e8ff',
    badgeText: '#581c87',
  },
  SL: {
    code: 'SL',
    label: 'Sick Leave',
    category: 'leave',
    colorClass: 'bg-red-100 text-red-900 border-red-300',
    badgeBg: '#fee2e2',
    badgeText: '#7f1d1d',
  },
  ML: {
    code: 'ML',
    label: 'Maternity Leave',
    category: 'leave',
    colorClass: 'bg-pink-100 text-pink-900 border-pink-300',
    badgeBg: '#fce7f3',
    badgeText: '#831843',
  },
  A: {
    code: 'A',
    label: 'Absent',
    category: 'leave',
    colorClass: 'bg-red-200 text-red-950 border-red-400',
    badgeBg: '#fecaca',
    badgeText: '#450a0a',
  },
  HD: {
    code: 'HD',
    label: 'Half Day',
    category: 'leave',
    colorClass: 'bg-orange-100 text-orange-900 border-orange-300',
    badgeBg: '#ffedd5',
    badgeText: '#7c2d12',
  },
  WL: {
    code: 'WL',
    label: 'Wellness Leave',
    category: 'leave',
    colorClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    badgeBg: '#d1fae5',
    badgeText: '#064e3b',
  },
  CO: {
    code: 'CO',
    label: 'Comp Off',
    category: 'leave',
    colorClass: 'bg-lime-100 text-lime-900 border-lime-300',
    badgeBg: '#ecfccb',
    badgeText: '#365314',
  },
};

export interface Nurse {
  id: string;
  slNo: number;
  name: string;
  glId: string;
  tier: ExperienceTier;
  isGeneralShiftDefault: boolean;
  active: boolean;
  resignedFromDay?: number;
}

export interface StaffingTarget {
  min: number;
  max: number;
}

export interface SkillMixTarget {
  minAbove5: number;
  min3to5: number;
  min1to3: number;
}

export interface RosterRules {
  staffing: {
    M: StaffingTarget;
    E: StaffingTarget;
    N: StaffingTarget;
  };
  skillMix: {
    M: SkillMixTarget;
    E: SkillMixTarget;
    N: SkillMixTarget;
  };
  nightRules: {
    minConsecutive: number;
    maxConsecutive: number;
    minOffAfterNight: number;
    minMonthlyNights: number;
    maxMonthlyNights: number;
  };
  offRules: {
    monthlyOffTarget: number;
    maxConsecutiveWorkDays: number;
    generalShiftSundayOff: boolean;
  };
  forbiddenTransitions: {
    noNtoM: boolean;
    noNtoE: boolean;
    noEtoM: boolean;
  };
}

export const DEFAULT_RULES: RosterRules = {
  staffing: {
    M: { min: 5, max: 8 },
    E: { min: 7, max: 8 },
    N: { min: 7, max: 8 },
  },
  skillMix: {
    M: { minAbove5: 3, min3to5: 1, min1to3: 0 },
    E: { minAbove5: 1, min3to5: 2, min1to3: 2 },
    N: { minAbove5: 1, min3to5: 1, min1to3: 0 },
  },
  nightRules: {
    minConsecutive: 4,
    maxConsecutive: 5,
    minOffAfterNight: 1,
    minMonthlyNights: 8,
    maxMonthlyNights: 9,
  },
  offRules: {
    monthlyOffTarget: 6,
    maxConsecutiveWorkDays: 5,
    generalShiftSundayOff: true,
  },
  forbiddenTransitions: {
    noNtoM: true,
    noNtoE: false,
    noEtoM: false,
  },
};

export interface AuditEntry {
  id: string;
  timestamp: string;
  description: string;
}

export interface MonthRoster {
  id: string; // e.g. '2026-12'
  year: number;
  month: number; // 1-12
  unit: string;
  hospitalName: string;
  hospitalSubtitle: string;
  hospitalAddress: string;
  accreditation: string;
  preparedBy: { name: string; id: string };
  approvedBy: { name: string; id: string };
  publicHolidays: number[];
  nurses: Nurse[];
  cells: Record<string, Record<number, ShiftCode>>;
  lockedCells: Record<string, Record<number, boolean>>;
  remarks: Record<string, string>;
  ignoredAlertIds?: string[];
  auditLog: AuditEntry[];
}

export interface RuleViolation {
  id: string;
  nurseId?: string;
  nurseName?: string;
  day?: number;
  severity: 'error' | 'warning';
  message: string;
  solution: string;
  fixAction?: {
    label: string;
    nurseId: string;
    day: number;
    newCode: ShiftCode;
  };
}

export interface RepairOption {
  id: string;
  title: string;
  strategy: 'OPTION_B_CALL_FROM_OFF' | 'OPTION_C_SHIFT_SWAP';
  disruptionScore: number;
  summary: string;
  changes: Array<{
    nurseId: string;
    nurseName: string;
    day: number;
    from: ShiftCode;
    to: ShiftCode;
    reason: string;
  }>;
  warnings: string[];
}
