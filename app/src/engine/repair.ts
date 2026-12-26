import { getDaysInMonth } from '../data/seedPicu';
import { MonthRoster, RepairOption, RosterRules, ShiftCode } from '../types/roster';
import { computeDailyCounts, isNurseActiveOnDay, isWorkingShift } from './validator';

export function findRepairOptions(
  roster: MonthRoster,
  rules: RosterRules,
  absentNurseId: string,
  day: number,
  neededShift: 'M' | 'E' | 'N',
  prevMonthTail?: Record<string, ShiftCode[]>
): RepairOption[] {
  const days = getDaysInMonth(roster.year, roster.month);
  const dailyCounts = computeDailyCounts(roster);
  const dayCounts = dailyCounts[day - 1];
  const options: RepairOption[] = [];

  if (!dayCounts) return options;

  const isCellLocked = (nurseId: string, d: number): boolean =>
    Boolean(roster.lockedCells[nurseId]?.[d]);

  const isTransitionSafe = (nurseId: string, targetShift: 'M' | 'E' | 'N'): boolean => {
    const prev = day > 1 ? roster.cells[nurseId]?.[day - 1] ?? '' : prevMonthTail?.[nurseId]?.slice(-1)[0] ?? '';
    const next = day < days ? roster.cells[nurseId]?.[day + 1] ?? '' : '';

    if (rules.forbiddenTransitions.noNtoM && prev === 'N' && targetShift === 'M') return false;
    if (rules.forbiddenTransitions.noNtoM && targetShift === 'N' && next === 'M') return false;
    if (rules.forbiddenTransitions.noNtoE && prev === 'N' && targetShift === 'E') return false;
    if (rules.forbiddenTransitions.noNtoE && targetShift === 'N' && next === 'E') return false;
    if (rules.forbiddenTransitions.noEtoM && prev === 'E' && targetShift === 'M') return false;
    if (rules.forbiddenTransitions.noEtoM && targetShift === 'E' && next === 'M') return false;

    if (rules.nightRules.minOffAfterNight >= 1) {
      if (prev === 'N' && targetShift !== 'N') return false;
      if (targetShift === 'N' && next !== '' && next !== 'N' && next !== 'O' && next !== 'PH') return false;
    }

    if (targetShift === 'N') {
      let consecN = 1;
      for (let d = day - 1; d >= 1 && roster.cells[nurseId]?.[d] === 'N'; d--) consecN++;
      for (let d = day + 1; d <= days && roster.cells[nurseId]?.[d] === 'N'; d++) consecN++;
      if (consecN > rules.nightRules.maxConsecutive) return false;
    }

    return true;
  };

  // Find a future day where the covering nurse can get Comp-Off (CO) without dropping below min or touching locked cells
  const findCompOffDay = (nurseId: string): number | null => {
    for (let d = day + 1; d <= days; d++) {
      if (!isNurseActiveOnDay({ active: true, resignedFromDay: roster.nurses.find((n) => n.id === nurseId)?.resignedFromDay }, d)) {
        continue;
      }
      if (isCellLocked(nurseId, d)) continue;
      const curr = roster.cells[nurseId]?.[d];
      if (curr !== 'M' && curr !== 'E') continue;
      const dc = dailyCounts[d - 1];
      if (dc && dc[curr] > rules.staffing[curr].min) {
        return d;
      }
    }
    return null;
  };

  // Option B: Call a nurse currently on Off ('O')
  for (const nurse of roster.nurses) {
    if (!isNurseActiveOnDay(nurse, day) || nurse.id === absentNurseId) continue;
    if (isCellLocked(nurse.id, day)) continue;
    const curr = roster.cells[nurse.id]?.[day];
    if (curr !== 'O') continue;

    if (!isTransitionSafe(nurse.id, neededShift)) continue;

    const warnings: string[] = [];
    let streak = 1;
    for (let d = day - 1; d >= 1 && isWorkingShift(roster.cells[nurse.id]?.[d] ?? ''); d--) streak++;
    for (let d = day + 1; d <= days && isWorkingShift(roster.cells[nurse.id]?.[d] ?? ''); d++) streak++;
    if (streak > rules.offRules.maxConsecutiveWorkDays) {
      warnings.push(`Gives ${nurse.name} ${streak} consecutive work days`);
    }
    if (nurse.isGeneralShiftDefault) {
      warnings.push(`${nurse.name} is usually on General (G) shift`);
    }

    const coDay = findCompOffDay(nurse.id);
    const changes: RepairOption['changes'] = [
      {
        nurseId: nurse.id,
        nurseName: nurse.name,
        day,
        from: 'O',
        to: neededShift,
        reason: `Cover ${neededShift} on Day ${day}`,
      },
    ];

    if (coDay) {
      const oldShift = roster.cells[nurse.id][coDay];
      changes.push({
        nurseId: nurse.id,
        nurseName: nurse.name,
        day: coDay,
        from: oldShift,
        to: 'CO',
        reason: `Comp-Off for working on Day ${day}`,
      });
    }

    options.push({
      id: `opt-b-${nurse.id}-${day}`,
      title: `Call ${nurse.name} from Off (Option B)`,
      strategy: 'OPTION_B_CALL_FROM_OFF',
      disruptionScore: (nurse.isGeneralShiftDefault ? 3 : 1) + warnings.length * 2,
      summary: coDay
        ? `Move ${nurse.name} (${nurse.tier}) from O → ${neededShift} on Day ${day}, and grant CO on Day ${coDay}.`
        : `Move ${nurse.name} (${nurse.tier}) from O → ${neededShift} on Day ${day} (assign CO manually later).`,
      changes,
      warnings,
    });
  }

  // Option C: Shift swap from another working shift with surplus (or G -> M/E)
  const candidateSourceShifts: Array<'M' | 'E' | 'G'> =
    neededShift === 'M' ? ['E', 'G'] : neededShift === 'E' ? ['M', 'G'] : ['E', 'M'];

  for (const srcShift of candidateSourceShifts) {
    if (srcShift !== 'G' && dayCounts[srcShift] <= rules.staffing[srcShift].min) {
      continue;
    }

    for (const nurse of roster.nurses) {
      if (!isNurseActiveOnDay(nurse, day) || nurse.id === absentNurseId) continue;
      if (isCellLocked(nurse.id, day)) continue;
      if (roster.cells[nurse.id]?.[day] !== srcShift) continue;

      if (!isTransitionSafe(nurse.id, neededShift)) continue;

      const warnings: string[] = [];
      if (srcShift === 'G') {
        warnings.push(`${nurse.name} moves from General (G) to ${neededShift}`);
      }

      options.push({
        id: `opt-c-${nurse.id}-${day}`,
        title: `Shift ${nurse.name}: ${srcShift} → ${neededShift} (Option C)`,
        strategy: 'OPTION_C_SHIFT_SWAP',
        disruptionScore: srcShift === 'G' ? 1.5 : 1,
        summary: `Move ${nurse.name} (${nurse.tier}) from ${srcShift} → ${neededShift} on Day ${day} (no Off days cancelled).`,
        changes: [
          {
            nurseId: nurse.id,
            nurseName: nurse.name,
            day,
            from: srcShift as ShiftCode,
            to: neededShift,
            reason: `Rebalance ${srcShift} surplus to cover ${neededShift}`,
          },
        ],
        warnings,
      });
    }
  }

  return options.sort((a, b) => a.disruptionScore - b.disruptionScore).slice(0, 6);
}

export function applyRepairOption(roster: MonthRoster, option: RepairOption): MonthRoster {
  const cells = { ...roster.cells };
  for (const ch of option.changes) {
    cells[ch.nurseId] = {
      ...(cells[ch.nurseId] ?? {}),
      [ch.day]: ch.to,
    };
  }
  return {
    ...roster,
    cells,
    auditLog: [
      ...roster.auditLog,
      {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        description: option.summary,
      },
    ],
  };
}
