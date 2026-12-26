import { getDaysInMonth, isSunday } from '../data/seedPicu';
import { MonthRoster, Nurse, RosterRules, ShiftCode } from '../types/roster';
import { isLeaveShift, isNurseActiveOnDay, isOffShift } from './validator';

export interface GenerateOptions {
  prevMonthTail?: Record<string, ShiftCode[]>;
}

function cloneCells(cells: Record<string, Record<number, ShiftCode>>): Record<string, Record<number, ShiftCode>> {
  const out: Record<string, Record<number, ShiftCode>> = {};
  for (const k of Object.keys(cells)) {
    out[k] = { ...cells[k] };
  }
  return out;
}

export function generateDraftRoster(
  roster: MonthRoster,
  rules: RosterRules,
  options: GenerateOptions = {}
): MonthRoster {
  const days = getDaysInMonth(roster.year, roster.month);
  const cells = cloneCells(roster.cells);
  const locked = roster.lockedCells;
  const prevTail = options.prevMonthTail ?? {};

  const carryOverLocked = new Set<string>();
  const isLocked = (nurseId: string, d: number): boolean => {
    if (carryOverLocked.has(`${nurseId}:${d}`)) return true;
    if (locked[nurseId]?.[d]) return true;
    const existing = roster.cells[nurseId]?.[d] ?? '';
    if (isLeaveShift(existing) || existing === 'PH') return true;
    return false;
  };

  // Clear unlocked cells for active nurses; blank out resigned days
  for (const nurse of roster.nurses) {
    if (!cells[nurse.id]) cells[nurse.id] = {};
    for (let d = 1; d <= days; d++) {
      if (!isNurseActiveOnDay(nurse, d)) {
        if (!isLocked(nurse.id, d)) cells[nurse.id][d] = '';
        continue;
      }
      if (isLocked(nurse.id, d)) continue;
      if (roster.publicHolidays.includes(d) && nurse.isGeneralShiftDefault) {
        cells[nurse.id][d] = 'PH';
      } else if (nurse.isGeneralShiftDefault) {
        cells[nurse.id][d] =
          rules.offRules.generalShiftSundayOff && isSunday(roster.year, roster.month, d) ? 'O' : 'G';
      } else {
        cells[nurse.id][d] = '';
      }
    }
  }

  const rotatingNurses = roster.nurses.filter(
    (n) => !n.isGeneralShiftDefault && (n.active || (n.resignedFromDay && n.resignedFromDay > 1))
  );
  if (rotatingNurses.length === 0) {
    return { ...roster, cells };
  }

  // Handle previous month Night carry-over & ongoing Night blocks into Day 1+
  for (const nurse of rotatingNurses) {
    const tail = prevTail[nurse.id] ?? [];
    let tailNights = 0;
    for (let i = tail.length - 1; i >= 0 && tail[i] === 'N'; i--) tailNights++;

    if (tailNights >= rules.nightRules.minConsecutive) {
      // Completed 4 or 5 nights at end of prev month -> automatic Off(s) scaled by nights worked
      const offsNeeded = Math.max(rules.nightRules.minOffAfterNight, tailNights >= 5 ? 2 : 1);
      for (let d = 1; d <= offsNeeded && d <= days; d++) {
        if (!isLocked(nurse.id, d)) {
          cells[nurse.id][d] = 'O';
          carryOverLocked.add(`${nurse.id}:${d}`);
        }
      }
    } else if (tailNights > 0) {
      // Ongoing Night block (1-3 nights at end of prev month) -> finish block to minConsecutive, then Off
      const remainingN = rules.nightRules.minConsecutive - tailNights;
      let completedAll = true;
      for (let d = 1; d <= remainingN && d <= days; d++) {
        if (!isNurseActiveOnDay(nurse, d)) {
          completedAll = false;
          break;
        }
        if (!isLocked(nurse.id, d)) {
          cells[nurse.id][d] = 'N';
          carryOverLocked.add(`${nurse.id}:${d}`);
        } else if (cells[nurse.id][d] !== 'N') {
          completedAll = false;
        }
      }
      const offDay = remainingN + 1;
      if (completedAll && offDay <= days && isNurseActiveOnDay(nurse, offDay) && !isLocked(nurse.id, offDay)) {
        cells[nurse.id][offDay] = 'O';
        carryOverLocked.add(`${nurse.id}:${offDay}`);
      }
    }
  }

  // Helper to count shifts on a given day across all active nurses
  const countDay = (d: number, shift: ShiftCode): number => {
    let c = 0;
    for (const n of roster.nurses) {
      if (isNurseActiveOnDay(n, d) && cells[n.id]?.[d] === shift) c++;
    }
    return c;
  };

  const countNurseShift = (nurseId: string, shift: ShiftCode): number => {
    let c = 0;
    for (let d = 1; d <= days; d++) {
      if (cells[nurseId][d] === shift) c++;
    }
    return c;
  };

  const countNurseOffs = (nurseId: string): number => {
    let c = 0;
    for (let d = 1; d <= days; d++) {
      if (isOffShift(cells[nurseId][d])) c++;
    }
    return c;
  };

  // Phase 1: Assign Night blocks (4 or 5 consecutive N + mandatory O after)
  // Each rotating nurse targets 8-9 nights/month (two blocks of 4, or one 4 + one 5)
  const blockLen = rules.nightRules.minConsecutive; // 4
  const maxBlockLen = rules.nightRules.maxConsecutive; // 5
  const offAfter = Math.max(1, rules.nightRules.minOffAfterNight);

  // Sort rotating nurses to interleave tiers for balanced night skill-mix
  const tierRank = (n: Nurse): number =>
    n.tier === '>5Y' ? 0 : n.tier === '3-5Y' ? 1 : n.tier === '1-3Y' ? 2 : 3;
  const interleavedNurses = [...rotatingNurses].sort((a, b) => {
    const diff = tierRank(a) - tierRank(b);
    return diff !== 0 ? diff : a.slNo - b.slNo;
  });

  // Two passes: first pass places 1st block of 4-5 nights, second pass places 2nd block
  for (let pass = 0; pass < 2; pass++) {
    for (let idx = 0; idx < interleavedNurses.length; idx++) {
      const nurse = interleavedNurses[idx];
      const currentNights = countNurseShift(nurse.id, 'N');
      if (currentNights >= rules.nightRules.maxMonthlyNights) continue;

      const targetLen =
        pass === 1 && currentNights + maxBlockLen <= rules.nightRules.maxMonthlyNights
          ? maxBlockLen
          : blockLen;

      // Find best start day that minimizes night deficit & avoids clumping
      let bestStart = -1;
      let bestScore = -Infinity;

      for (let start = 1; start <= days - targetLen + 1; start++) {
        // Check if block [start .. start + targetLen - 1] + offAfter is free
        let ok = true;
        // Avoid starting right next to an existing N block (including prevMonthTail)
        const prev1 = start > 1 ? cells[nurse.id][start - 1] : prevTail[nurse.id]?.slice(-1)[0] ?? '';
        const prev2 =
          start > 2
            ? cells[nurse.id][start - 2]
            : start === 2
            ? prevTail[nurse.id]?.slice(-1)[0] ?? ''
            : prevTail[nurse.id]?.slice(-2, -1)[0] ?? '';
        if (prev1 === 'N' || prev2 === 'N') ok = false;

        for (let d = start; d < start + targetLen; d++) {
          if (!isNurseActiveOnDay(nurse, d) || (cells[nurse.id][d] !== '' && cells[nurse.id][d] !== 'N')) {
            ok = false;
            break;
          }
          if (countDay(d, 'N') >= rules.staffing.N.max) {
            ok = false;
            break;
          }
        }
        // Check mandatory Off after block (never merge into another N block!)
        for (let o = 0; o < offAfter; o++) {
          const od = start + targetLen + o;
          if (od <= days && isNurseActiveOnDay(nurse, od)) {
            const odCell = cells[nurse.id][od];
            if (odCell === 'N' || (odCell !== '' && !isOffShift(odCell))) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) continue;

        // Score: prefer days where Night count is below target min (7)
        let score = 0;
        for (let d = start; d < start + targetLen; d++) {
          const nCount = countDay(d, 'N');
          if (nCount < rules.staffing.N.min) {
            score += (rules.staffing.N.min - nCount) * 10;
          } else {
            score -= 5;
          }
          // Skill mix bonus if senior
          if (nurse.tier === '>5Y' || nurse.tier === '3-5Y') {
            const seniorOnNight = rotatingNurses.filter(
              (rn) => isNurseActiveOnDay(rn, d) && (rn.tier === '>5Y' || rn.tier === '3-5Y') && cells[rn.id][d] === 'N'
            ).length;
            if (seniorOnNight < 2) score += 6;
          }
        }
        // Scale stagger window cleanly to month length (28..31 days)
        const maxStart = Math.max(1, days - targetLen + 1);
        const half = Math.max(1, Math.floor(maxStart / 2));
        const idealWindow = pass === 0 ? (idx % half) + 1 : Math.min(maxStart, (idx % half) + half + 1);
        score -= Math.abs(start - idealWindow) * 0.3;

        if (score > bestScore) {
          bestScore = score;
          bestStart = start;
        }
      }

      if (bestStart !== -1 && (bestScore > -10 || currentNights < rules.nightRules.minMonthlyNights)) {
        for (let d = bestStart; d < bestStart + targetLen; d++) {
          if (!isLocked(nurse.id, d)) cells[nurse.id][d] = 'N';
        }
        for (let o = 0; o < offAfter; o++) {
          const od = bestStart + targetLen + o;
          if (od <= days && isNurseActiveOnDay(nurse, od) && !isLocked(nurse.id, od) && cells[nurse.id][od] === '') {
            cells[nurse.id][od] = 'O';
          }
        }
      }
    }
  }

  // Phase 2: Place remaining Offs (target 6 Offs/month, 1 Off every 4-5 working days, rotate Sundays)
  const sundays: number[] = [];
  for (let d = 1; d <= days; d++) {
    if (isSunday(roster.year, roster.month, d)) sundays.push(d);
  }

  for (let idx = 0; idx < rotatingNurses.length; idx++) {
    const nurse = rotatingNurses[idx];
    let offs = countNurseOffs(nurse.id);

    // Prorate off target if nurse resigned mid-month or has heavy leave
    let activeNonLeaveDays = 0;
    for (let d = 1; d <= days; d++) {
      if (isNurseActiveOnDay(nurse, d) && !isLeaveShift(cells[nurse.id][d])) {
        activeNonLeaveDays++;
      }
    }
    const targetOffs =
      activeNonLeaveDays >= days
        ? rules.offRules.monthlyOffTarget
        : Math.max(0, Math.round((rules.offRules.monthlyOffTarget * activeNonLeaveDays) / days));

    // First try to give 1 rotated Sunday off if they don't have one yet
    const hasSundayOff = sundays.some((sd) => isNurseActiveOnDay(nurse, sd) && isOffShift(cells[nurse.id][sd]));
    if (!hasSundayOff && offs < targetOffs && sundays.length > 0) {
      const preferredSun = sundays[idx % sundays.length];
      if (isNurseActiveOnDay(nurse, preferredSun) && !isLocked(nurse.id, preferredSun) && cells[nurse.id][preferredSun] === '') {
        cells[nurse.id][preferredSun] = 'O';
        offs++;
      }
    }

    // Walk through the month (starting from prevTail streak) and insert O in [d-2..d] with highest surplus
    const dailyNeededForStreak = rules.staffing.M.min + rules.staffing.E.min + rules.staffing.N.min;
    const tail = prevTail[nurse.id] ?? [];
    let streak = 0;
    for (let i = tail.length - 1; i >= 0; i--) {
      const tc = tail[i];
      if (tc === 'M' || tc === 'E' || tc === 'N' || tc === 'G') streak++;
      else break;
    }
    for (let d = 1; d <= days; d++) {
      if (!isNurseActiveOnDay(nurse, d)) {
        streak = 0;
        continue;
      }
      const c = cells[nurse.id][d];
      if (isOffShift(c) || isLeaveShift(c)) {
        streak = 0;
      } else {
        streak++;
        if (streak > rules.offRules.maxConsecutiveWorkDays) {
          let bestOffDay = -1;
          let bestSurplus = -Infinity;
          for (let cand = Math.max(1, d - 2); cand <= d; cand++) {
            if (!isNurseActiveOnDay(nurse, cand) || cells[nurse.id][cand] !== '' || isLocked(nurse.id, cand)) continue;
            const avail = rotatingNurses.filter(
              (rn) => isNurseActiveOnDay(rn, cand) && !isOffShift(cells[rn.id][cand]) && !isLeaveShift(cells[rn.id][cand])
            ).length;
            const surplus = avail - dailyNeededForStreak;
            if (surplus > bestSurplus) {
              bestSurplus = surplus;
              bestOffDay = cand;
            }
          }
          if (bestOffDay !== -1) {
            cells[nurse.id][bestOffDay] = 'O';
            offs++;
            streak = d - bestOffDay;
          }
        }
      }
    }

    // If still below targetOffs, place remaining O's on days with highest surplus of available staff
    while (offs < targetOffs) {
      let bestDay = -1;
      let bestGapScore = -Infinity;
      const dailyNeeded = rules.staffing.M.min + rules.staffing.E.min + rules.staffing.N.min;

      for (let d = 1; d <= days; d++) {
        if (!isNurseActiveOnDay(nurse, d) || cells[nurse.id][d] !== '' || isLocked(nurse.id, d)) continue;
        let dist = 99;
        for (let k = 1; k <= days; k++) {
          if (isOffShift(cells[nurse.id][k])) {
            dist = Math.min(dist, Math.abs(k - d));
          }
        }
        const workingOrUnassigned = rotatingNurses.filter(
          (rn) => isNurseActiveOnDay(rn, d) && !isOffShift(cells[rn.id][d]) && !isLeaveShift(cells[rn.id][d])
        ).length;
        const surplus = workingOrUnassigned - dailyNeeded;
        const score = surplus * 10 + Math.min(dist, 6) * 2;
        if (score > bestGapScore) {
          bestGapScore = score;
          bestDay = d;
        }
      }
      if (bestDay === -1) break;
      cells[nurse.id][bestDay] = 'O';
      offs++;
    }
  }

  // Phase 3: Fill remaining blank working days with M or E respecting transitions & staffing/skill-mix
  for (let d = 1; d <= days; d++) {
    const unassigned = rotatingNurses.filter(
      (n) => isNurseActiveOnDay(n, d) && cells[n.id][d] === '' && !isLocked(n.id, d)
    );

    // Sort so nurses with N yesterday are handled first (they CANNOT take M if noNtoM)
    unassigned.sort((a, b) => {
      const prevA = d > 1 ? cells[a.id][d - 1] : prevTail[a.id]?.slice(-1)[0] ?? '';
      const prevB = d > 1 ? cells[b.id][d - 1] : prevTail[b.id]?.slice(-1)[0] ?? '';
      const aRestricted = prevA === 'N' ? 0 : 1;
      const bRestricted = prevB === 'N' ? 0 : 1;
      return aRestricted - bRestricted;
    });

    for (const nurse of unassigned) {
      const prev = d > 1 ? cells[nurse.id][d - 1] : prevTail[nurse.id]?.slice(-1)[0] ?? '';
      const next = d < days ? cells[nurse.id][d + 1] : '';

      // If nurse just finished Night and needs mandatory rest, give Off
      if (prev === 'N' && rules.nightRules.minOffAfterNight >= 1) {
        cells[nurse.id][d] = 'O';
        continue;
      }

      const canM =
        !(rules.forbiddenTransitions.noNtoM && prev === 'N') &&
        !(rules.forbiddenTransitions.noEtoM && prev === 'E');
      const canE =
        !(rules.forbiddenTransitions.noNtoE && prev === 'N') &&
        !(rules.forbiddenTransitions.noEtoM && next === 'M');

      if (!canM && !canE) {
        cells[nurse.id][d] = 'O';
        continue;
      }
      if (!canM && canE) {
        cells[nurse.id][d] = 'E';
        continue;
      }
      if (!canE && canM) {
        cells[nurse.id][d] = 'M';
        continue;
      }

      const mCount = countDay(d, 'M');
      const eCount = countDay(d, 'E');

      // Skill mix need check (>5Y, 3-5Y, 1-3Y)
      const mAbove5 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '>5Y' && cells[rn.id]?.[d] === 'M').length;
      const eAbove5 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '>5Y' && cells[rn.id]?.[d] === 'E').length;
      const m3to5 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '3-5Y' && cells[rn.id]?.[d] === 'M').length;
      const e3to5 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '3-5Y' && cells[rn.id]?.[d] === 'E').length;
      const m1to3 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '1-3Y' && cells[rn.id]?.[d] === 'M').length;
      const e1to3 = roster.nurses.filter((rn) => isNurseActiveOnDay(rn, d) && rn.tier === '1-3Y' && cells[rn.id]?.[d] === 'E').length;

      let mScore = (rules.staffing.M.min - mCount) * 10;
      let eScore = (rules.staffing.E.min - eCount) * 10;

      if (nurse.tier === '>5Y') {
        if (mAbove5 < rules.skillMix.M.minAbove5) mScore += 15;
        if (eAbove5 < rules.skillMix.E.minAbove5) eScore += 15;
      } else if (nurse.tier === '3-5Y') {
        if (m3to5 < rules.skillMix.M.min3to5) mScore += 12;
        if (e3to5 < rules.skillMix.E.min3to5) eScore += 12;
      } else if (nurse.tier === '1-3Y') {
        if (m1to3 < rules.skillMix.M.min1to3) mScore += 10;
        if (e1to3 < rules.skillMix.E.min1to3) eScore += 10;
      }

      // Balance total M vs E per nurse
      const nurseM = countNurseShift(nurse.id, 'M');
      const nurseE = countNurseShift(nurse.id, 'E');
      mScore -= nurseM * 0.4;
      eScore -= nurseE * 0.4;

      if (mCount >= rules.staffing.M.max) mScore -= 100;
      if (eCount >= rules.staffing.E.max) eScore -= 100;

      cells[nurse.id][d] = mScore >= eScore ? 'M' : 'E';
    }
  }

  // Phase 4: Rebalance O days if any day fell below M/E minimum while another day has surplus
  const totalMinDay = rules.staffing.M.min + rules.staffing.E.min;
  for (let d = 1; d <= days; d++) {
    let safety = 0;
    while (countDay(d, 'M') + countDay(d, 'E') < totalMinDay && safety < 5) {
      safety++;
      let swapped = false;
      for (const nurse of rotatingNurses) {
        if (!isNurseActiveOnDay(nurse, d) || cells[nurse.id][d] !== 'O' || isLocked(nurse.id, d)) continue;
        const prevD = d > 1 ? cells[nurse.id][d - 1] : prevTail[nurse.id]?.slice(-1)[0] ?? '';
        if (prevD === 'N' && rules.nightRules.minOffAfterNight >= 1) continue;

        let surplusDay = -1;
        for (let d2 = 1; d2 <= days; d2++) {
          if (d2 === d || isLocked(nurse.id, d2)) continue;
          const c2 = cells[nurse.id][d2];
          if (c2 !== 'M' && c2 !== 'E') continue;
          if (countDay(d2, 'M') + countDay(d2, 'E') > totalMinDay + 1) {
            surplusDay = d2;
            break;
          }
        }
        if (surplusDay !== -1) {
          const needM = countDay(d, 'M') < rules.staffing.M.min;
          const canTakeM = !(rules.forbiddenTransitions.noNtoM && prevD === 'N') && !(rules.forbiddenTransitions.noEtoM && prevD === 'E');
          cells[nurse.id][d] = needM && canTakeM ? 'M' : 'E';
          cells[nurse.id][surplusDay] = 'O';
          swapped = true;
          break;
        }
      }
      if (!swapped) break;
    }
  }

  return {
    ...roster,
    cells,
    auditLog: [
      ...roster.auditLog,
      {
        id: `gen-${Date.now()}`,
        timestamp: new Date().toISOString(),
        description: 'Generated draft roster using PICU rules',
      },
    ],
  };
}
