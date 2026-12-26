import { getDaysInMonth, isSunday } from '../data/seedPicu';
import {
  ExperienceTier,
  MonthRoster,
  RosterRules,
  RuleViolation,
  SHIFT_META,
  ShiftCode,
} from '../types/roster';

export interface DailyCounts {
  day: number;
  M: number;
  E: number;
  N: number;
  G: number;
  O: number;
  Leave: number;
  byTier: Record<'M' | 'E' | 'N', Record<ExperienceTier, number>>;
}

export interface NurseMonthlyStats {
  M: number;
  E: number;
  N: number;
  G: number;
  O: number;
  Leave: number;
  sundayO: number;
  totalWorked: number;
}

export function isNurseActiveOnDay(nurse: { active: boolean; resignedFromDay?: number }, day: number): boolean {
  if (!nurse.active && !nurse.resignedFromDay) return false;
  if (!nurse.active && nurse.resignedFromDay) return day < nurse.resignedFromDay;
  if (nurse.resignedFromDay && day >= nurse.resignedFromDay) return false;
  return true;
}

export function isWorkingShift(code: ShiftCode): boolean {
  return code === 'M' || code === 'E' || code === 'N' || code === 'G';
}

export function isOffShift(code: ShiftCode): boolean {
  return code === 'O' || code === 'PH';
}

export function isLeaveShift(code: ShiftCode): boolean {
  if (!code) return false;
  return SHIFT_META[code]?.category === 'leave';
}

export function computeDailyCounts(roster: MonthRoster): DailyCounts[] {
  const days = getDaysInMonth(roster.year, roster.month);
  const result: DailyCounts[] = [];

  for (let d = 1; d <= days; d++) {
    const counts: DailyCounts = {
      day: d,
      M: 0,
      E: 0,
      N: 0,
      G: 0,
      O: 0,
      Leave: 0,
      byTier: {
        M: { '>5Y': 0, '3-5Y': 0, '1-3Y': 0, '0-1Y': 0 },
        E: { '>5Y': 0, '3-5Y': 0, '1-3Y': 0, '0-1Y': 0 },
        N: { '>5Y': 0, '3-5Y': 0, '1-3Y': 0, '0-1Y': 0 },
      },
    };

    for (const nurse of roster.nurses) {
      if (!isNurseActiveOnDay(nurse, d)) continue;
      const code = roster.cells[nurse.id]?.[d] ?? '';
      if (code === 'M' || code === 'E' || code === 'N') {
        counts[code]++;
        counts.byTier[code][nurse.tier]++;
      } else if (code === 'G') {
        counts.G++;
      } else if (isOffShift(code)) {
        counts.O++;
      } else if (isLeaveShift(code)) {
        counts.Leave++;
      }
    }
    result.push(counts);
  }
  return result;
}

export function computeNurseStats(roster: MonthRoster, nurseId: string): NurseMonthlyStats {
  const days = getDaysInMonth(roster.year, roster.month);
  const stats: NurseMonthlyStats = { M: 0, E: 0, N: 0, G: 0, O: 0, Leave: 0, sundayO: 0, totalWorked: 0 };

  for (let d = 1; d <= days; d++) {
    const code = roster.cells[nurseId]?.[d] ?? '';
    if (code === 'M') {
      stats.M++;
      stats.totalWorked++;
    } else if (code === 'E') {
      stats.E++;
      stats.totalWorked++;
    } else if (code === 'N') {
      stats.N++;
      stats.totalWorked++;
    } else if (code === 'G') {
      stats.G++;
      stats.totalWorked++;
    } else if (isOffShift(code)) {
      stats.O++;
      if (isSunday(roster.year, roster.month, d)) {
        stats.sundayO++;
      }
    } else if (isLeaveShift(code)) {
      stats.Leave++;
    }
  }
  return stats;
}

export function validateRoster(
  roster: MonthRoster,
  rules: RosterRules,
  prevMonthTail?: Record<string, ShiftCode[]>
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const days = getDaysInMonth(roster.year, roster.month);
  const dailyCounts = computeDailyCounts(roster);
  const monthShort = new Date(roster.year, roster.month - 1, 1).toLocaleString('en-US', { month: 'short' });

  // 1. Daily staffing & skill mix checks in plain English
  for (const dc of dailyCounts) {
    (['M', 'E', 'N'] as const).forEach((shift) => {
      const count = dc[shift];
      const { min, max } = rules.staffing[shift];
      const shiftLabel = SHIFT_META[shift].label;

      if (count < min) {
        const diff = min - count;
        violations.push({
          id: `staff-low-${shift}-${dc.day}`,
          day: dc.day,
          severity: 'error',
          message: `${shiftLabel} on ${monthShort} ${dc.day} only has ${count} nurses (needs at least ${min}).`,
          solution: `Assign ${diff} more nurse${diff > 1 ? 's' : ''} to ${shiftLabel} (${shift}) on ${monthShort} ${dc.day}, or move someone from Off / another shift.`,
        });
      } else if (count > max) {
        violations.push({
          id: `staff-high-${shift}-${dc.day}`,
          day: dc.day,
          severity: 'warning',
          message: `${shiftLabel} on ${monthShort} ${dc.day} has ${count} nurses (more than the limit of ${max}).`,
          solution: `Move ${count - max} nurse(s) from ${shiftLabel} to another shift that needs help or give them an Off (O).`,
        });
      }

      const mix = rules.skillMix[shift];
      if (dc.byTier[shift]['>5Y'] < mix.minAbove5) {
        violations.push({
          id: `mix-5y-${shift}-${dc.day}`,
          day: dc.day,
          severity: 'warning',
          message: `${shiftLabel} on ${monthShort} ${dc.day} has ${dc.byTier[shift]['>5Y']} very senior nurses (>5 yrs), target is ${mix.minAbove5}.`,
          solution: `Swap a >5 yrs nurse onto ${shiftLabel} on ${monthShort} ${dc.day} if one is available.`,
        });
      }
      if (dc.byTier[shift]['3-5Y'] < mix.min3to5) {
        violations.push({
          id: `mix-3to5-${shift}-${dc.day}`,
          day: dc.day,
          severity: 'warning',
          message: `${shiftLabel} on ${monthShort} ${dc.day} has ${dc.byTier[shift]['3-5Y']} mid-senior nurses (3–5 yrs), target is ${mix.min3to5}.`,
          solution: `Swap a 3–5 yrs nurse onto ${shiftLabel} on ${monthShort} ${dc.day} for better supervision.`,
        });
      }
      if (dc.byTier[shift]['1-3Y'] < mix.min1to3) {
        violations.push({
          id: `mix-1to3-${shift}-${dc.day}`,
          day: dc.day,
          severity: 'warning',
          message: `${shiftLabel} on ${monthShort} ${dc.day} has ${dc.byTier[shift]['1-3Y']} nurses (1–3 yrs), target is ${mix.min1to3}.`,
          solution: `Swap a 1–3 yrs nurse onto ${shiftLabel} on ${monthShort} ${dc.day}.`,
        });
      }
    });
  }

  // 2. Per-nurse transition, night block, and consecutive work checks
  for (const nurse of roster.nurses) {
    if (!nurse.active && !nurse.resignedFromDay) continue;
    const tail = prevMonthTail?.[nurse.id] ?? [];
    let consecWork = 0;
    let consecNight = 0;

    for (const prev of tail) {
      if (isWorkingShift(prev)) consecWork++;
      else consecWork = 0;
      if (prev === 'N') consecNight++;
      else consecNight = 0;
    }

    let prevShift: ShiftCode = tail.length > 0 ? tail[tail.length - 1] : '';
    let monthlyNights = 0;
    let monthlyOffs = 0;
    let monthlyLeaves = 0;
    let activeDaysInMonth = 0;

    for (let d = 1; d <= days; d++) {
      if (!isNurseActiveOnDay(nurse, d)) {
        consecWork = 0;
        consecNight = 0;
        prevShift = '';
        continue;
      }
      activeDaysInMonth++;
      const curr = roster.cells[nurse.id]?.[d] ?? '';

      if (curr === 'N') monthlyNights++;
      if (isOffShift(curr)) monthlyOffs++;
      if (isLeaveShift(curr)) monthlyLeaves++;

      // Transition checks
      if (rules.forbiddenTransitions.noNtoM && prevShift === 'N' && curr === 'M') {
        violations.push({
          id: `ntom-${nurse.id}-${d}`,
          nurseId: nurse.id,
          nurseName: nurse.name,
          day: d,
          severity: 'error',
          message: `${nurse.name} is on Morning right after a Night shift on ${monthShort} ${d} (not allowed).`,
          solution: `Change ${nurse.name}'s ${monthShort} ${d} shift to Off (O) so she gets rest after Night duty.`,
          fixAction: {
            label: `Give Off (O) on ${monthShort} ${d}`,
            nurseId: nurse.id,
            day: d,
            newCode: 'O',
          },
        });
      }
      if (rules.forbiddenTransitions.noNtoE && prevShift === 'N' && curr === 'E') {
        violations.push({
          id: `ntoe-${nurse.id}-${d}`,
          nurseId: nurse.id,
          nurseName: nurse.name,
          day: d,
          severity: 'error',
          message: `${nurse.name} is on Evening right after a Night shift on ${monthShort} ${d}.`,
          solution: `Change ${nurse.name}'s ${monthShort} ${d} shift to Off (O) first.`,
          fixAction: {
            label: `Give Off (O) on ${monthShort} ${d}`,
            nurseId: nurse.id,
            day: d,
            newCode: 'O',
          },
        });
      }
      if (rules.forbiddenTransitions.noEtoM && prevShift === 'E' && curr === 'M') {
        violations.push({
          id: `etom-${nurse.id}-${d}`,
          nurseId: nurse.id,
          nurseName: nurse.name,
          day: d,
          severity: 'error',
          message: `${nurse.name} is on Morning right after an Evening shift on ${monthShort} ${d}.`,
          solution: `Change ${nurse.name}'s ${monthShort} ${d} shift to Evening (E) or Off (O).`,
        });
      }

      // Mandatory Off after Night block ends
      if (prevShift === 'N' && curr !== 'N' && curr !== '' && !isOffShift(curr) && !isLeaveShift(curr)) {
        if (rules.nightRules.minOffAfterNight >= 1) {
          violations.push({
            id: `off-after-n-${nurse.id}-${d}`,
            nurseId: nurse.id,
            nurseName: nurse.name,
            day: d,
            severity: 'error',
            message: `${nurse.name} finished Night shifts and needs an Off day on ${monthShort} ${d} (currently ${curr}).`,
            solution: `Change ${monthShort} ${d} to Off (O) so she gets her mandatory rest after Night duty.`,
            fixAction: {
              label: `Give Off (O) on ${monthShort} ${d}`,
              nurseId: nurse.id,
              day: d,
              newCode: 'O',
            },
          });
        }
      }

      if (curr === 'N') {
        consecNight++;
        if (consecNight > rules.nightRules.maxConsecutive) {
          violations.push({
            id: `max-n-${nurse.id}-${d}`,
            nurseId: nurse.id,
            nurseName: nurse.name,
            day: d,
            severity: 'error',
            message: `${nurse.name} has ${consecNight} Night shifts in a row by ${monthShort} ${d} (max allowed is ${rules.nightRules.maxConsecutive}).`,
            solution: `Give ${nurse.name} an Off (O) on ${monthShort} ${d} to end her Night block safely.`,
            fixAction: {
              label: `Give Off (O) on ${monthShort} ${d}`,
              nurseId: nurse.id,
              day: d,
              newCode: 'O',
            },
          });
        }
      } else {
        if (d > 1 && consecNight > 0 && consecNight < rules.nightRules.minConsecutive && prevShift === 'N') {
          violations.push({
            id: `min-n-${nurse.id}-${d - 1}`,
            nurseId: nurse.id,
            nurseName: nurse.name,
            day: d - 1,
            severity: 'warning',
            message: `${nurse.name} only did ${consecNight} Night shifts in a row ending ${monthShort} ${d - 1} (usual block is ${rules.nightRules.minConsecutive}–${rules.nightRules.maxConsecutive}).`,
            solution: `If she wasn't continuing from last month, consider extending to ${rules.nightRules.minConsecutive} Nights or leave as is if intentional.`,
          });
        }
        consecNight = 0;
      }

      if (isWorkingShift(curr)) {
        consecWork++;
        const limit = nurse.isGeneralShiftDefault ? 6 : rules.offRules.maxConsecutiveWorkDays;
        if (consecWork > limit) {
          violations.push({
            id: `consec-work-${nurse.id}-${d}`,
            nurseId: nurse.id,
            nurseName: nurse.name,
            day: d,
            severity: 'warning',
            message: `${nurse.name} is working ${consecWork} days straight by ${monthShort} ${d} (without an Off).`,
            solution: `Give ${nurse.name} an Off (O) on ${monthShort} ${d} (or move one of her earlier Offs closer).`,
            fixAction: {
              label: `Give Off (O) on ${monthShort} ${d}`,
              nurseId: nurse.id,
              day: d,
              newCode: 'O',
            },
          });
        }
      } else {
        consecWork = 0;
      }

      prevShift = curr;
    }

    const availableNonLeaveDays = activeDaysInMonth - monthlyLeaves;
    if (!nurse.isGeneralShiftDefault && !nurse.resignedFromDay && availableNonLeaveDays >= 15) {
      if (monthlyNights < rules.nightRules.minMonthlyNights || monthlyNights > rules.nightRules.maxMonthlyNights) {
        violations.push({
          id: `monthly-n-${nurse.id}`,
          nurseId: nurse.id,
          nurseName: nurse.name,
          severity: 'warning',
          message: `${nurse.name} has ${monthlyNights} Night shifts this month (target is ${rules.nightRules.minMonthlyNights}–${rules.nightRules.maxMonthlyNights}).`,
          solution:
            monthlyNights < rules.nightRules.minMonthlyNights
              ? `Add ${rules.nightRules.minMonthlyNights - monthlyNights} more Night shift(s) for ${nurse.name} for fair rotation.`
              : `Reduce ${nurse.name}'s Night shifts by ${monthlyNights - rules.nightRules.maxMonthlyNights} so she isn't overloaded.`,
        });
      }
    }

    const proratedOffTarget =
      availableNonLeaveDays >= days
        ? rules.offRules.monthlyOffTarget
        : Math.max(0, Math.round((rules.offRules.monthlyOffTarget * Math.max(0, availableNonLeaveDays)) / days));

    if (!nurse.isGeneralShiftDefault && proratedOffTarget > 0 && monthlyOffs < proratedOffTarget) {
      violations.push({
        id: `monthly-o-${nurse.id}`,
        nurseId: nurse.id,
        nurseName: nurse.name,
        severity: 'warning',
        message: `${nurse.name} only has ${monthlyOffs} Off days this month (should have ${proratedOffTarget}).`,
        solution: `Give ${nurse.name} ${proratedOffTarget - monthlyOffs} more Off (O) day(s) on days with extra staff.`,
      });
    }
  }

  return violations;
}
