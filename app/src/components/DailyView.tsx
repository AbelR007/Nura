import React from 'react';
import { Lock } from 'lucide-react';
import { getDaysInMonth, isSunday } from '../data/seedPicu';
import {
  MonthRoster,
  Nurse,
  RosterRules,
  SHIFT_META,
  ShiftCode,
  TIER_LABELS,
  TIER_ORDER,
} from '../types/roster';
import { computeDailyCounts, isLeaveShift, isOffShift } from '../engine/validator';

interface Props {
  roster: MonthRoster;
  rules: RosterRules;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  onTapCell: (nurse: Nurse, day: number) => void;
}

type FilterType = 'ALL' | 'M' | 'E' | 'N' | 'G' | 'O' | 'LEAVE';

export const DailyView: React.FC<Props> = ({
  roster,
  rules,
  selectedDay,
  onSelectDay,
  onTapCell,
}) => {
  const [filter, setFilter] = React.useState<FilterType>('ALL');
  const dayRefs = React.useRef<Record<number, HTMLButtonElement | null>>({});
  const days = getDaysInMonth(roster.year, roster.month);

  React.useEffect(() => {
    dayRefs.current[selectedDay]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedDay]);
  const dailyCounts = React.useMemo(() => computeDailyCounts(roster), [roster]);
  const dc = dailyCounts[selectedDay - 1];

  const dayNurses = (nurse: Nurse): boolean => {
    const code = roster.cells[nurse.id]?.[selectedDay] ?? '';
    if (filter === 'ALL') return true;
    if (filter === 'LEAVE') return isLeaveShift(code);
    if (filter === 'O') return isOffShift(code);
    return code === filter;
  };

  const statusPill = (label: string, count: number, min: number, max: number) => {
    const ok = count >= min && count <= max;
    const low = count < min;
    return (
      <div
        className={`flex flex-col items-center px-2 py-1.5 rounded-lg border text-xs ${
          low
            ? 'bg-red-50 border-red-300 text-red-800'
            : ok
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : 'bg-amber-50 border-amber-300 text-amber-900'
        }`}
      >
        <span className="font-mono font-bold text-sm">
          {count}
          <span className="text-[10px] font-normal opacity-75">/{min}-{max}</span>
        </span>
        <span className="text-[10px] font-semibold">{label}</span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Horizontal Day Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 pt-1 px-1 snap-x">
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const sun = isSunday(roster.year, roster.month, d);
          const ph = roster.publicHolidays.includes(d);
          const c = dailyCounts[d - 1];
          const short =
            c.M < rules.staffing.M.min || c.E < rules.staffing.E.min || c.N < rules.staffing.N.min;
          const active = d === selectedDay;

          return (
            <button
              key={d}
              ref={(el) => {
                dayRefs.current[d] = el;
              }}
              onClick={() => onSelectDay(d)}
              className={`snap-center shrink-0 w-11 h-14 rounded-lg flex flex-col items-center justify-center border transition ${
                active
                  ? 'bg-[#0d6e6e] text-white border-[#0d6e6e] shadow-sm'
                  : sun || ph
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <span className="text-[10px] font-medium opacity-80">
                {new Date(roster.year, roster.month - 1, d).toLocaleString('en-US', { weekday: 'short' })}
              </span>
              <span className="text-sm font-mono font-bold leading-tight">{d}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                  short ? 'bg-red-500' : active ? 'bg-emerald-300' : 'bg-emerald-500'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Live Headcount Bar */}
      {dc && (
        <div className="grid grid-cols-6 gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
          {statusPill('Morning', dc.M, rules.staffing.M.min, rules.staffing.M.max)}
          {statusPill('Evening', dc.E, rules.staffing.E.min, rules.staffing.E.max)}
          {statusPill('Night', dc.N, rules.staffing.N.min, rules.staffing.N.max)}
          <div className="flex flex-col items-center px-2 py-1.5 rounded-xl border bg-teal-50 border-teal-200 text-teal-900 text-xs">
            <span className="font-bold text-sm">{dc.G}</span>
            <span className="text-[10px] font-semibold">Gen</span>
          </div>
          <div className="flex flex-col items-center px-2 py-1.5 rounded-xl border bg-slate-50 border-slate-200 text-slate-700 text-xs">
            <span className="font-bold text-sm">{dc.O}</span>
            <span className="text-[10px] font-semibold">Off</span>
          </div>
          <div className="flex flex-col items-center px-2 py-1.5 rounded-xl border bg-purple-50 border-purple-200 text-purple-900 text-xs">
            <span className="font-bold text-sm">{dc.Leave}</span>
            <span className="text-[10px] font-semibold">Leave</span>
          </div>
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(['ALL', 'M', 'E', 'N', 'G', 'O', 'LEAVE'] as FilterType[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 border ${
              filter === f
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {f === 'ALL' ? 'All Staff' : f === 'LEAVE' ? 'Leaves' : f}
          </button>
        ))}
      </div>

      {/* Nurses by Experience Tier */}
      <div className="space-y-3 pb-20">
        {TIER_ORDER.map((tier) => {
          const list = roster.nurses.filter((n) => n.tier === tier && dayNurses(n));
          if (list.length === 0) return null;

          return (
            <div key={tier} className="bg-white rounded-lg border border-slate-200 border-t-2 border-t-[#0d6e6e] overflow-hidden">
              <div className="px-3.5 py-2 bg-rose-50/70 border-b border-rose-100 flex items-center justify-between">
                <span className="text-xs font-bold text-rose-800 tracking-wide">{TIER_LABELS[tier]}</span>
                <span className="text-[11px] text-rose-700 font-medium">{list.length} nurses</span>
              </div>
              <div className="divide-y divide-slate-100">
                {list.map((nurse) => {
                  const code: ShiftCode = roster.cells[nurse.id]?.[selectedDay] ?? '';
                  const locked = roster.lockedCells[nurse.id]?.[selectedDay] ?? false;
                  const meta = code ? SHIFT_META[code] : null;

                  return (
                    <button
                      key={nurse.id}
                      onClick={() => onTapCell(nurse, selectedDay)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50 active:bg-slate-100 text-left transition"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono text-slate-400 w-5">{nurse.slNo}.</span>
                          <span className={`font-medium text-sm truncate ${!nurse.active ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {nurse.name}
                          </span>
                          {nurse.isGeneralShiftDefault && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 font-semibold">
                              G-Default
                            </span>
                          )}
                        </div>
                        {!nurse.active && (
                          <span className="text-[11px] text-rose-600 ml-6">{roster.remarks[nurse.id] || 'Resigned'}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {locked && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                        <span
                          className={`min-w-[2.75rem] text-center px-2.5 py-1 rounded-md font-mono text-xs font-bold border ${
                            meta ? meta.colorClass : 'bg-slate-100 text-slate-400 border-slate-200'
                          }`}
                        >
                          {code || '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
