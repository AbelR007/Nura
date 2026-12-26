import React from 'react';
import {
  AlertCircle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  HelpCircle,
  Printer,
  Settings,
  Sparkles,
  Table2,
  User,
  Wrench,
} from 'lucide-react';
import {
  createDec2026SeedRoster,
  createMonthRoster,
  formatMonthId,
  getDaysInMonth,
  getMonthLabel,
  SEED_PICU_NURSES,
  SUGGESTED_PUBLIC_HOLIDAYS,
} from './data/seedPicu';
import {
  DEFAULT_RULES,
  MonthRoster,
  Nurse,
  RepairOption,
  RosterRules,
  RuleViolation,
  ShiftCode,
} from './types/roster';
import { generateDraftRoster } from './engine/scheduler';
import { validateRoster } from './engine/validator';
import { applyRepairOption, findRepairOptions } from './engine/repair';
import {
  downloadJsonBackup,
  loadState,
  parseBackupFile,
  requestPersistentStorage,
  saveState,
} from './engine/storage';
import { exportRosterToExcel } from './engine/exportExcel';
import { DailyView } from './components/DailyView';
import { NurseView } from './components/NurseView';
import { FullSheetView } from './components/FullSheetView';
import { ShiftPickerSheet } from './components/ShiftPickerSheet';
import { RepairModal } from './components/RepairModal';
import { StaffAndRulesModal } from './components/StaffAndRulesModal';

type ViewTab = 'DAILY' | 'NURSE' | 'SHEET';

export function App() {
  const [year, setYear] = React.useState(2026);
  const [month, setMonth] = React.useState(12);
  const [selectedDay, setSelectedDay] = React.useState(1);
  const [viewTab, setViewTab] = React.useState<ViewTab>('DAILY');

  const [rules, setRules] = React.useState<RosterRules>(DEFAULT_RULES);
  const [nurses, setNurses] = React.useState<Nurse[]>(SEED_PICU_NURSES);
  const [rosters, setRosters] = React.useState<Record<string, MonthRoster>>(() => ({
    '2026-12': createDec2026SeedRoster(),
  }));
  const [loaded, setLoaded] = React.useState(false);

  // Modals & Popups
  const [editingCell, setEditingCell] = React.useState<{ nurse: Nurse; day: number } | null>(null);
  const [repairTarget, setRepairTarget] = React.useState<{
    nurse: Nurse;
    day: number;
    neededShift: 'M' | 'E' | 'N';
    leaveCode: 'SL' | 'A' | 'PL' | 'WL' | 'ML';
  } | null>(null);
  const [showSettings, setShowSettings] = React.useState(false);
  const [showAlerts, setShowAlerts] = React.useState(false);
  const [selectedAlert, setSelectedAlert] = React.useState<RuleViolation | null>(null);
  const [showHolidayBar, setShowHolidayBar] = React.useState(false);
  const [newHolidayDay, setNewHolidayDay] = React.useState('');
  const [pendingPrint, setPendingPrint] = React.useState(false);

  // Load persisted state from IndexedDB on mount & request persistent phone storage
  React.useEffect(() => {
    requestPersistentStorage();
    (async () => {
      try {
        const savedRules = await loadState<RosterRules>('rules', DEFAULT_RULES);
        const savedNurses = await loadState<Nurse[]>('nurses', SEED_PICU_NURSES);
        const defaultDec = createDec2026SeedRoster();
        const savedRosters = await loadState<Record<string, MonthRoster>>('rosters', {
          '2026-12': defaultDec,
        });

        // If local seed has real Dec 2026 data and cached Dec 2026 was from an older empty seed, upgrade it
        const cachedDec = savedRosters['2026-12'];
        const hasRealSeed = defaultDec.auditLog.some((a) => a.id === 'seed-dec-2026');
        const cachedHasSeed = cachedDec?.auditLog?.some((a) => a.id === 'seed-dec-2026');
        if (hasRealSeed && !cachedHasSeed) {
          savedRosters['2026-12'] = defaultDec;
          setNurses(SEED_PICU_NURSES);
        } else {
          setNurses(savedNurses);
        }

        setRules(savedRules);
        setRosters(savedRosters);
      } catch {
        // Safe fallback already initialized in state
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Debounced auto-save whenever state changes
  React.useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      saveState('rules', rules);
    }, 300);
    return () => clearTimeout(t);
  }, [rules, loaded]);

  React.useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      saveState('nurses', nurses);
    }, 300);
    return () => clearTimeout(t);
  }, [nurses, loaded]);

  React.useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      saveState('rosters', rosters);
    }, 300);
    return () => clearTimeout(t);
  }, [rosters, loaded]);

  // Reliable print trigger once FullSheetView has committed
  React.useEffect(() => {
    if (!pendingPrint || viewTab !== 'SHEET') return;
    const raf = requestAnimationFrame(() => {
      window.print();
      setPendingPrint(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingPrint, viewTab]);

  const monthId = formatMonthId(year, month);
  const currentRoster: MonthRoster = React.useMemo(() => {
    if (rosters[monthId]) return rosters[monthId];
    return createMonthRoster(year, month, nurses);
  }, [rosters, monthId, year, month, nurses]);

  // Previous month tail for carry-over (e.g. Dec 27-31 -> Jan 1+)
  const prevMonthTail = React.useMemo(() => {
    const prevY = month === 1 ? year - 1 : year;
    const prevM = month === 1 ? 12 : month - 1;
    const prevRoster = rosters[formatMonthId(prevY, prevM)];
    if (!prevRoster) return undefined;
    const prevDays = getDaysInMonth(prevY, prevM);
    const tail: Record<string, ShiftCode[]> = {};
    for (const n of prevRoster.nurses) {
      const arr: ShiftCode[] = [];
      for (let d = Math.max(1, prevDays - 4); d <= prevDays; d++) {
        arr.push(prevRoster.cells[n.id]?.[d] ?? '');
      }
      tail[n.id] = arr;
    }
    return tail;
  }, [rosters, year, month]);

  const violations = React.useMemo(
    () => validateRoster(currentRoster, rules, prevMonthTail),
    [currentRoster, rules, prevMonthTail]
  );

  const ignoredSet = React.useMemo(
    () => new Set(currentRoster.ignoredAlertIds ?? []),
    [currentRoster.ignoredAlertIds]
  );
  const activeViolations = violations.filter((v) => !ignoredSet.has(v.id));
  const ignoredViolations = violations.filter((v) => ignoredSet.has(v.id));

  const errorCount = activeViolations.filter((v) => v.severity === 'error').length;
  const warningCount = activeViolations.filter((v) => v.severity === 'warning').length;

  const toggleIgnoreAlert = (alertId: string) => {
    const current = currentRoster.ignoredAlertIds ?? [];
    const next = current.includes(alertId)
      ? current.filter((id) => id !== alertId)
      : [...current, alertId];
    updateCurrentRoster({ ...currentRoster, ignoredAlertIds: next });
  };

  const handleDoSolution = (v: RuleViolation) => {
    if (v.fixAction) {
      handleApplyQuickFix(v);
      return;
    }
    if (v.day) {
      setSelectedDay(v.day);
      setViewTab('DAILY');
      if (v.nurseId) {
        const target = currentRoster.nurses.find((n) => n.id === v.nurseId);
        if (target) setEditingCell({ nurse: target, day: v.day });
      }
      setShowAlerts(false);
      setSelectedAlert(null);
    }
  };

  const updateCurrentRoster = React.useCallback(
    (updater: MonthRoster | ((prevRoster: MonthRoster) => MonthRoster)) => {
      setRosters((prev) => {
        const base = prev[monthId] ?? createMonthRoster(year, month, nurses);
        const next = typeof updater === 'function' ? updater(base) : updater;
        return { ...prev, [monthId]: next };
      });
    },
    [monthId, year, month, nurses]
  );

  const changeMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y--;
    } else if (m > 12) {
      m = 1;
      y++;
    }
    setYear(y);
    setMonth(m);
    setSelectedDay(1);
    setSelectedAlert(null);
    setEditingCell(null);
    setRepairTarget(null);
    setNewHolidayDay('');
  };

  const handleGenerateDraft = () => {
    const generated = generateDraftRoster(currentRoster, rules, { prevMonthTail });
    updateCurrentRoster(generated);
  };

  const handleSelectCell = (code: ShiftCode, lock: boolean) => {
    if (!editingCell) return;
    const { nurse, day } = editingCell;
    const updated: MonthRoster = {
      ...currentRoster,
      cells: {
        ...currentRoster.cells,
        [nurse.id]: {
          ...(currentRoster.cells[nurse.id] ?? {}),
          [day]: code,
        },
      },
      lockedCells: {
        ...currentRoster.lockedCells,
        [nurse.id]: {
          ...(currentRoster.lockedCells[nurse.id] ?? {}),
          [day]: lock,
        },
      },
    };
    updateCurrentRoster(updated);
    setEditingCell(null);
  };

  const handleApplyQuickFix = (v: RuleViolation) => {
    if (!v.fixAction) return;
    const { nurseId, day, newCode } = v.fixAction;
    const updated: MonthRoster = {
      ...currentRoster,
      cells: {
        ...currentRoster.cells,
        [nurseId]: {
          ...(currentRoster.cells[nurseId] ?? {}),
          [day]: newCode,
        },
      },
    };
    updateCurrentRoster(updated);
    setSelectedAlert(null);
  };

  const togglePublicHoliday = (day: number) => {
    const exists = currentRoster.publicHolidays.includes(day);
    const nextHolidays = exists
      ? currentRoster.publicHolidays.filter((d) => d !== day)
      : [...currentRoster.publicHolidays, day].sort((a, b) => a - b);

    // Update G-shift default nurses on that day immediately
    const nextCells = { ...currentRoster.cells };
    for (const n of currentRoster.nurses) {
      if (n.active && n.isGeneralShiftDefault) {
        nextCells[n.id] = {
          ...(nextCells[n.id] ?? {}),
          [day]: exists ? 'G' : 'PH',
        };
      }
    }
    updateCurrentRoster({ ...currentRoster, publicHolidays: nextHolidays, cells: nextCells });
  };

  const repairOptions = React.useMemo(() => {
    if (!repairTarget) return [];
    const simulated: MonthRoster = {
      ...currentRoster,
      cells: {
        ...currentRoster.cells,
        [repairTarget.nurse.id]: {
          ...(currentRoster.cells[repairTarget.nurse.id] ?? {}),
          [repairTarget.day]: repairTarget.leaveCode,
        },
      },
    };
    return findRepairOptions(
      simulated,
      rules,
      repairTarget.nurse.id,
      repairTarget.day,
      repairTarget.neededShift,
      prevMonthTail
    );
  }, [repairTarget, currentRoster, rules, prevMonthTail]);

  const handleApplyRepair = (opt: RepairOption) => {
    if (!repairTarget) return;
    const withLeave: MonthRoster = {
      ...currentRoster,
      cells: {
        ...currentRoster.cells,
        [repairTarget.nurse.id]: {
          ...(currentRoster.cells[repairTarget.nurse.id] ?? {}),
          [repairTarget.day]: repairTarget.leaveCode,
        },
      },
      lockedCells: {
        ...currentRoster.lockedCells,
        [repairTarget.nurse.id]: {
          ...(currentRoster.lockedCells[repairTarget.nurse.id] ?? {}),
          [repairTarget.day]: true,
        },
      },
    };
    const repaired = applyRepairOption(withLeave, opt);
    updateCurrentRoster(repaired);
    setRepairTarget(null);
  };

  const handleUpdateNurses = (nextNurses: Nurse[]) => {
    const normalized = nextNurses.map((n, idx) => ({ ...n, slNo: idx + 1 }));
    setNurses(normalized);
    updateCurrentRoster({ ...currentRoster, nurses: normalized });
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const payload = parseBackupFile(text);
      setRules(payload.rules);
      setNurses(payload.nurses);
      setRosters(payload.rosters);
      setEditingCell(null);
      setRepairTarget(null);
      setSelectedAlert(null);
      if (!payload.rosters[monthId]) {
        const firstKey = Object.keys(payload.rosters).sort()[0];
        if (firstKey && /^\d{4}-\d{2}$/.test(firstKey)) {
          const [ry, rm] = firstKey.split('-').map(Number);
          setYear(ry);
          setMonth(rm);
          setSelectedDay(1);
        }
      }
      alert('Backup restored successfully!');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to restore backup.');
    }
  };

  const daysInMonth = getDaysInMonth(year, month);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top App Bar — Nura Brand */}
      <header className="sticky top-0 z-30 bg-[#0d6e6e] text-white shadow-md border-b border-teal-900/40 no-print">
        <div className="max-w-6xl mx-auto px-3 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-950/60 border border-teal-400/30 flex items-center justify-center shrink-0">
              <span className="font-display font-extrabold text-lg text-white leading-none">
                N<span className="text-amber-400">.</span>
              </span>
            </div>
            <div>
              <h1 className="font-display font-bold text-xl tracking-tight leading-none">Nura</h1>
              <p className="text-[11px] text-teal-100/90 mt-0.5">
                {currentRoster.unit || 'Ward'} Roster
                {currentRoster.preparedBy.name ? ` • ${currentRoster.preparedBy.name}` : ''}
              </p>
            </div>
          </div>

          {/* Month Switcher */}
          <div className="flex items-center gap-1 bg-teal-950/50 border border-teal-500/25 rounded-lg px-1.5 py-1">
            <button onClick={() => changeMonth(-1)} className="p-1.5 rounded-md hover:bg-teal-700" aria-label="Previous month">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-display font-bold px-2 min-w-[120px] text-center">
              {getMonthLabel(year, month)}
            </span>
            <button onClick={() => changeMonth(1)} className="p-1.5 rounded-md hover:bg-teal-700" aria-label="Next month">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button
            onClick={() => setShowSettings(true)}
            className="px-3 py-2 rounded-lg bg-teal-900/60 border border-teal-500/30 hover:bg-teal-700 flex items-center gap-1.5 text-xs font-semibold"
            aria-label="Staff and Settings"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Staff & Rules</span>
          </button>
        </div>

        {/* Action Strip */}
        <div className="max-w-6xl mx-auto px-3 pb-3 flex flex-wrap items-center gap-2">
          <button
            onClick={handleGenerateDraft}
            className="px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-sm font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition"
          >
            <Sparkles className="w-4 h-4" />
            Make Roster
          </button>

          <button
            onClick={() => setShowHolidayBar(!showHolidayBar)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
              showHolidayBar
                ? 'bg-white text-teal-950 border-white'
                : 'bg-teal-950/30 border-teal-400/25 hover:bg-teal-900/50 text-white'
            }`}
          >
            <CalendarPlus className="w-4 h-4" />
            Holidays ({currentRoster.publicHolidays.length})
          </button>

          <button
            onClick={async () => {
              try {
                await exportRosterToExcel(currentRoster);
              } catch (err) {
                alert(err instanceof Error ? err.message : 'Could not export Excel file.');
              }
            }}
            className="px-3 py-2 rounded-lg bg-teal-950/30 border border-teal-400/25 hover:bg-teal-900/50 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>

          <button
            onClick={() => {
              setViewTab('SHEET');
              setPendingPrint(true);
            }}
            className="px-3 py-2 rounded-lg bg-teal-950/30 border border-teal-400/25 hover:bg-teal-900/50 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            PDF / Print
          </button>

          <button
            onClick={() => setShowAlerts(!showAlerts)}
            className={`ml-auto px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
              errorCount > 0
                ? 'bg-rose-600 border-rose-500 text-white'
                : warningCount > 0
                ? 'bg-amber-200 border-amber-300 text-amber-950'
                : 'bg-emerald-950/40 border-emerald-400/30 text-emerald-50'
            }`}
          >
            {activeViolations.length === 0 ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            {activeViolations.length === 0
              ? ignoredViolations.length > 0
                ? `Reviewed (${ignoredViolations.length} ignored)`
                : 'All Checked ✓'
              : `Check (${activeViolations.length})`}
          </button>
        </div>
      </header>

      {/* Quick Public Holiday Picker Bar */}
      {showHolidayBar && (
        <div className="max-w-6xl w-full mx-auto px-3 pt-3 no-print">
          <div className="bg-white rounded-2xl border border-teal-200 p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">
                Public Holidays for {getMonthLabel(year, month)}
              </p>
              <span className="text-xs text-slate-500">Tap a holiday to add/remove, then tap Make Roster</span>
            </div>

            {/* Suggested holidays for this month */}
            {(SUGGESTED_PUBLIC_HOLIDAYS[month] ?? []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {(SUGGESTED_PUBLIC_HOLIDAYS[month] ?? []).map((h) => {
                  const active = currentRoster.publicHolidays.includes(h.day);
                  return (
                    <button
                      key={h.day}
                      onClick={() => togglePublicHoliday(h.day)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        active
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}Day {h.day} ({h.name})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Add custom holiday day */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="number"
                min={1}
                max={daysInMonth}
                placeholder={`Day (1-${daysInMonth})`}
                value={newHolidayDay}
                onChange={(e) => setNewHolidayDay(e.target.value)}
                className="w-32 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                onClick={() => {
                  const d = Number(newHolidayDay);
                  if (d >= 1 && d <= daysInMonth && !currentRoster.publicHolidays.includes(d)) {
                    togglePublicHoliday(d);
                    setNewHolidayDay('');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold"
              >
                Add Holiday
              </button>

              {currentRoster.publicHolidays.map((d) => (
                <button
                  key={d}
                  onClick={() => togglePublicHoliday(d)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-900 text-xs font-bold"
                  title="Tap to remove"
                >
                  Day {d} ✕
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Plain-English Alerts & Solutions Panel (Do Solution or Ignore) */}
      {showAlerts && (
        <div className="max-w-6xl w-full mx-auto px-3 pt-3 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm max-h-80 overflow-y-auto space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Roster Check —{' '}
                  {activeViolations.length === 0 ? (
                    <span className="text-emerald-700">Ready to Export ✓</span>
                  ) : (
                    <span>
                      {activeViolations.length} to review
                      {ignoredViolations.length > 0 ? ` • ${ignoredViolations.length} ignored` : ''}
                    </span>
                  )}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Review each item: tap <strong>Do Solution</strong> to fix it, or <strong>Ignore</strong> if it is intentional.
                </p>
              </div>
              <button onClick={() => setShowAlerts(false)} className="text-xs font-bold text-slate-500 px-2 py-1">
                Hide
              </button>
            </div>

            {activeViolations.length === 0 && ignoredViolations.length === 0 && (
              <div className="flex items-center gap-2 text-sm text-emerald-700 font-semibold py-2">
                <CheckCircle2 className="w-5 h-5" />
                Everything looks great! All staffing & rest rules are followed.
              </div>
            )}

            {/* Active (Unreviewed) Issues */}
            {activeViolations.length > 40 && (
              <p className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg">
                Showing first 40 of {activeViolations.length} items.
              </p>
            )}
            {activeViolations.slice(0, 40).map((v) => (
              <div
                key={v.id}
                onClick={() => setSelectedAlert(v)}
                className={`p-3 rounded-xl border cursor-pointer transition ${
                  v.severity === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-snug">{v.message}</p>
                  <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold underline">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Details
                  </span>
                </div>
                <p className="text-xs opacity-85 mt-1">
                  <strong>Solution:</strong> {v.solution}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {(v.fixAction || v.day) && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDoSolution(v);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      {v.fixAction ? v.fixAction.label : 'Do Solution (Go to Day)'}
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleIgnoreAlert(v.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/80 border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100"
                  >
                    Ignore (Reviewed)
                  </button>
                </div>
              </div>
            ))}

            {/* Passive / Ignored Issues */}
            {ignoredViolations.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Ignored / Reviewed ({ignoredViolations.length})
                </p>
                {ignoredViolations.map((v) => (
                  <div
                    key={v.id}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-100/80 text-slate-500 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{v.message}</p>
                      <p className="text-[11px] text-slate-400">Marked as reviewed/ignored</p>
                    </div>
                    <button
                      onClick={() => toggleIgnoreAlert(v.id)}
                      className="shrink-0 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-600 text-[11px] font-semibold"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-2 sm:px-3 py-3">
        {viewTab === 'DAILY' && (
          <DailyView
            roster={currentRoster}
            rules={rules}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onTapCell={(nurse, day) => setEditingCell({ nurse, day })}
          />
        )}

        {viewTab === 'NURSE' && (
          <NurseView
            roster={currentRoster}
            onTapCell={(nurse, day) => setEditingCell({ nurse, day })}
            onUpdateRemark={(nurseId, remark) =>
              updateCurrentRoster({
                ...currentRoster,
                remarks: { ...currentRoster.remarks, [nurseId]: remark },
              })
            }
          />
        )}

        {viewTab === 'SHEET' && (
          <FullSheetView
            roster={currentRoster}
            onTapCell={(nurse, day) => setEditingCell({ nurse, day })}
          />
        )}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-lg no-print">
        <div className="max-w-md mx-auto grid grid-cols-3">
          <button
            onClick={() => setViewTab('DAILY')}
            className={`py-3 flex flex-col items-center gap-0.5 text-xs font-bold ${
              viewTab === 'DAILY' ? 'text-teal-700 bg-teal-50/50' : 'text-slate-500'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            Daily View
          </button>
          <button
            onClick={() => setViewTab('NURSE')}
            className={`py-3 flex flex-col items-center gap-0.5 text-xs font-bold ${
              viewTab === 'NURSE' ? 'text-teal-700 bg-teal-50/50' : 'text-slate-500'
            }`}
          >
            <User className="w-5 h-5" />
            Per Nurse
          </button>
          <button
            onClick={() => setViewTab('SHEET')}
            className={`py-3 flex flex-col items-center gap-0.5 text-xs font-bold ${
              viewTab === 'SHEET' ? 'text-teal-700 bg-teal-50/50' : 'text-slate-500'
            }`}
          >
            <Table2 className="w-5 h-5" />
            Full Sheet
          </button>
        </div>
      </nav>

      {/* Alert Detail / Solution Popup */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-slate-900">What is wrong & how to fix it</h3>
            <p className="text-sm text-slate-800 bg-rose-50 p-3 rounded-xl border border-rose-200">
              {selectedAlert.message}
            </p>
            <div className="text-sm text-slate-800 bg-emerald-50 p-3 rounded-xl border border-emerald-200">
              <strong>Solution:</strong> {selectedAlert.solution}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {(selectedAlert.fixAction || selectedAlert.day) && (
                <button
                  onClick={() => handleDoSolution(selectedAlert)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-teal-700 text-white text-sm font-bold"
                >
                  {selectedAlert.fixAction ? selectedAlert.fixAction.label : 'Do Solution'}
                </button>
              )}
              <button
                onClick={() => {
                  toggleIgnoreAlert(selectedAlert.id);
                  setSelectedAlert(null);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 text-sm font-bold"
              >
                Ignore
              </button>
              <button
                onClick={() => setSelectedAlert(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-600 text-sm font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Picker Bottom Sheet */}
      {editingCell && (
        <ShiftPickerSheet
          nurse={editingCell.nurse}
          day={editingCell.day}
          currentCode={currentRoster.cells[editingCell.nurse.id]?.[editingCell.day] ?? ''}
          isLocked={currentRoster.lockedCells[editingCell.nurse.id]?.[editingCell.day] ?? false}
          onSelect={handleSelectCell}
          onTriggerRepair={() => {
            const code = currentRoster.cells[editingCell.nurse.id]?.[editingCell.day];
            if (code === 'M' || code === 'E' || code === 'N') {
              setRepairTarget({
                nurse: editingCell.nurse,
                day: editingCell.day,
                neededShift: code,
                leaveCode: 'SL',
              });
              setEditingCell(null);
            }
          }}
          onClose={() => setEditingCell(null)}
        />
      )}

      {/* Dynamic Repair Modal */}
      {repairTarget && (
        <RepairModal
          absentNurse={repairTarget.nurse}
          day={repairTarget.day}
          neededShift={repairTarget.neededShift}
          leaveCode={repairTarget.leaveCode}
          options={repairOptions}
          onSelectLeaveCode={(code) => setRepairTarget({ ...repairTarget, leaveCode: code })}
          onApply={handleApplyRepair}
          onClose={() => setRepairTarget(null)}
        />
      )}

      {/* Staff, Rules & Backup Modal */}
      {showSettings && (
        <StaffAndRulesModal
          nurses={currentRoster.nurses}
          rules={rules}
          hospitalName={currentRoster.hospitalName}
          hospitalAddress={currentRoster.hospitalAddress}
          accreditation={currentRoster.accreditation}
          unit={currentRoster.unit}
          publicHolidays={currentRoster.publicHolidays}
          preparedBy={currentRoster.preparedBy}
          approvedBy={currentRoster.approvedBy}
          onUpdateNurses={handleUpdateNurses}
          onUpdateRules={setRules}
          onUpdateMeta={(meta) => updateCurrentRoster({ ...currentRoster, ...meta })}
          onDownloadBackup={() =>
            downloadJsonBackup({
              version: 1,
              exportedAt: new Date().toISOString(),
              rules,
              nurses,
              rosters,
            })
          }
          onRestoreBackup={handleRestoreBackup}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
