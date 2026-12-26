import React from 'react';
import { getDaysInMonth, isSunday } from '../data/seedPicu';
import { MonthRoster, Nurse, SHIFT_META, TIER_LABELS } from '../types/roster';
import { computeNurseStats } from '../engine/validator';

interface Props {
  roster: MonthRoster;
  onTapCell: (nurse: Nurse, day: number) => void;
  onUpdateRemark: (nurseId: string, remark: string) => void;
}

export const NurseView: React.FC<Props> = ({ roster, onTapCell, onUpdateRemark }) => {
  const [selectedNurseId, setSelectedNurseId] = React.useState<string>(roster.nurses[0]?.id ?? '');
  const nurse = roster.nurses.find((n) => n.id === selectedNurseId) ?? roster.nurses[0];
  const days = getDaysInMonth(roster.year, roster.month);

  if (!nurse) return null;

  const stats = computeNurseStats(roster, nurse.id);

  return (
    <div className="space-y-3 pb-20">
      {/* Nurse Selector */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 border-t-2 border-t-[#0d6e6e] space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
          Select Nurse
        </label>
        <select
          value={nurse.id}
          onChange={(e) => setSelectedNurseId(e.target.value)}
          className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900"
        >
          {roster.nurses.map((n) => (
            <option key={n.id} value={n.id}>
              {n.slNo}. {n.name} ({TIER_LABELS[n.tier]}){!n.active ? ' — Resigned' : ''}
            </option>
          ))}
        </select>

        {/* Monthly Fairness Stats */}
        <div className="grid grid-cols-6 gap-1.5 pt-1 text-center">
          {[
            { label: 'M', val: stats.M, cls: 'bg-sky-50 text-sky-900' },
            { label: 'E', val: stats.E, cls: 'bg-amber-50 text-amber-900' },
            { label: 'N', val: stats.N, cls: 'bg-indigo-50 text-indigo-900' },
            { label: 'G', val: stats.G, cls: 'bg-teal-50 text-teal-900' },
            { label: 'Off', val: stats.O, cls: 'bg-slate-100 text-slate-800' },
            { label: 'Sun O', val: stats.sundayO, cls: 'bg-rose-50 text-rose-800' },
          ].map((s) => (
            <div key={s.label} className={`p-1.5 rounded-md ${s.cls}`}>
              <div className="text-sm font-mono font-bold">{s.val}</div>
              <div className="text-[10px] font-medium">{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 31-Day Calendar Grid */}
      <div className="bg-white p-3 rounded-lg border border-slate-200">
        <div className="grid grid-cols-7 gap-1.5 text-center mb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => (
            <div key={w} className="text-[10px] font-bold text-slate-400 uppercase">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: new Date(roster.year, roster.month - 1, 1).getDay() }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
            const code = roster.cells[nurse.id]?.[d] ?? '';
            const meta = code ? SHIFT_META[code] : null;
            const sun = isSunday(roster.year, roster.month, d);
            const ph = roster.publicHolidays.includes(d);

            return (
              <button
                key={d}
                onClick={() => onTapCell(nurse, d)}
                className={`p-1.5 rounded-md border flex flex-col items-center justify-between min-h-[3.25rem] transition ${
                  meta ? meta.colorClass : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span className={`text-[10px] font-mono font-bold ${sun || ph ? 'text-rose-600 underline' : ''}`}>{d}</span>
                <span className="text-xs font-mono font-extrabold">{code || '—'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Remarks */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
          Remarks (appears in Remarks column on Fortis sheet)
        </label>
        <input
          type="text"
          value={roster.remarks[nurse.id] ?? ''}
          onChange={(e) => onUpdateRemark(nurse.id, e.target.value)}
          placeholder="e.g. PL 26/12, SL, Resigned..."
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>
    </div>
  );
};
