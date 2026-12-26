import React from 'react';
import { getDaysInMonth, getMonthLabel, isSunday } from '../data/seedPicu';
import { MonthRoster, Nurse, SHIFT_META, TIER_LABELS, TIER_ORDER } from '../types/roster';
import { computeDailyCounts } from '../engine/validator';

interface Props {
  roster: MonthRoster;
  onTapCell: (nurse: Nurse, day: number) => void;
}

export const FullSheetView: React.FC<Props> = ({ roster, onTapCell }) => {
  const days = getDaysInMonth(roster.year, roster.month);
  const dailyCounts = React.useMemo(() => computeDailyCounts(roster), [roster]);
  const totalCols = 3 + days + 1;

  return (
    <div className="print-sheet bg-white rounded-lg border border-slate-300 p-2 sm:p-4 pb-24 overflow-x-auto">
      {/* Organization Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-slate-800 pb-2 mb-2 min-w-[900px]">
        <div>
          <div className="text-base font-extrabold tracking-tight text-slate-900 font-display">
            {roster.hospitalName || 'Nura Ward Roster'}{' '}
            {roster.hospitalSubtitle && <span className="font-semibold text-xs">{roster.hospitalSubtitle}</span>}
          </div>
          {roster.hospitalAddress && <div className="text-[10px] text-slate-600">{roster.hospitalAddress}</div>}
          {roster.accreditation && <div className="text-[10px] font-medium text-slate-700">{roster.accreditation}</div>}
        </div>

        <div className="text-center">
          <h2 className="text-lg font-black tracking-wide uppercase text-slate-900">NURSES DUTY ROSTER</h2>
        </div>

        <div className="text-right text-xs font-bold text-slate-900 space-y-0.5">
          <div>MONTH: <span className="underline">{getMonthLabel(roster.year, roster.month)}</span></div>
          <div>UNIT: <span className="underline">{roster.unit}</span></div>
        </div>
      </div>

      {/* Main 31-day Table */}
      <table className="w-full min-w-[900px] border-collapse text-[11px]">
        <thead>
          <tr className="bg-slate-100 text-slate-900">
            <th className="border border-slate-400 px-1 py-1 text-center min-w-[42px] w-[42px] sticky left-0 bg-slate-100 z-10">
              Sl. No.
            </th>
            <th className="border border-slate-400 px-2 py-1 text-left min-w-[130px] sticky left-[42px] bg-slate-100 z-10">
              Name
            </th>
            <th className="border border-slate-400 px-1.5 py-1 text-center min-w-[68px]">
              GL Nurses ID
            </th>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const sun = isSunday(roster.year, roster.month, d);
              const ph = roster.publicHolidays.includes(d);
              return (
                <th
                  key={d}
                  className={`border border-slate-400 px-0.5 py-1 text-center w-6 ${
                    sun || ph ? 'bg-rose-100 text-rose-700 font-black' : ''
                  }`}
                >
                  <span className={sun || ph ? 'inline-block rounded-full border border-rose-600 px-1 leading-tight' : ''}>
                    {d}
                  </span>
                </th>
              );
            })}
            <th className="border border-slate-400 px-2 py-1 text-left min-w-[95px]">Remarks</th>
          </tr>
        </thead>

        <tbody>
          {TIER_ORDER.map((tier) => {
            const tierNurses = roster.nurses.filter((n) => n.tier === tier);
            if (tierNurses.length === 0) return null;

            return (
              <React.Fragment key={tier}>
                <tr className="bg-rose-50/80">
                  <td
                    colSpan={totalCols}
                    className="border border-slate-400 px-2 py-0.5 font-bold text-rose-800 text-[10px] tracking-wider"
                  >
                    {TIER_LABELS[tier]}
                  </td>
                </tr>
                {tierNurses.map((nurse) => (
                  <tr key={nurse.id} className="hover:bg-slate-50">
                    <td className="border border-slate-300 px-1 py-1 text-center font-mono text-[10px] min-w-[42px] w-[42px] sticky left-0 bg-white z-10">
                      {nurse.slNo}
                    </td>
                    <td
                      className={`border border-slate-300 px-2 py-1 font-medium truncate max-w-[140px] sticky left-[42px] bg-white z-10 ${
                        !nurse.active ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {nurse.name}
                    </td>
                    <td className="border border-slate-300 px-1 py-0.5 text-center text-[10px] text-slate-600">
                      {nurse.glId}
                    </td>
                    {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
                      const code = roster.cells[nurse.id]?.[d] ?? '';
                      const meta = code ? SHIFT_META[code] : null;
                      return (
                        <td
                          key={d}
                          onClick={() => onTapCell(nurse, d)}
                          className="border border-slate-300 p-0 text-center cursor-pointer select-none"
                          style={
                            meta
                              ? { backgroundColor: meta.badgeBg, color: meta.badgeText }
                              : undefined
                          }
                        >
                          <span className="block py-1 font-mono font-bold text-[10px] leading-tight">
                            {code}
                          </span>
                        </td>
                      );
                    })}
                    <td className="border border-slate-300 px-1.5 py-0.5 text-[10px] text-slate-700">
                      {roster.remarks[nurse.id] ?? (!nurse.active ? 'Resigned' : '')}
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            );
          })}

          {/* Bottom Summary: No. of Staff */}
          {(
            [
              { label: 'Morning', key: 'M' },
              { label: 'Evening', key: 'E' },
              { label: 'Night', key: 'N' },
              { label: 'Off', key: 'O' },
              { label: 'Leave', key: 'Leave' },
            ] as const
          ).map((row, idx) => (
            <tr key={row.key} className="bg-slate-50 font-bold">
              {idx === 0 && (
                <td
                  colSpan={2}
                  rowSpan={5}
                  className="border border-slate-400 px-2 py-1 text-center align-middle text-xs font-extrabold text-slate-800 sticky left-0 bg-slate-100 z-10"
                >
                  No. of Staff
                </td>
              )}
              <td className="border border-slate-400 px-1.5 py-0.5 text-left text-[10px] text-slate-800">
                {row.label}
              </td>
              {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
                <td key={d} className="border border-slate-400 px-0.5 py-0.5 text-center text-[10px]">
                  {dailyCounts[d - 1]?.[row.key] ?? 0}
                </td>
              ))}
              <td className="border border-slate-400" />
            </tr>
          ))}
        </tbody>
      </table>

      {/* Prepared By / Approved By Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-3 pt-2 text-xs text-slate-900 min-w-[900px]">
        <div className="flex items-center gap-4">
          <span className="font-bold">Prepared By:</span>
          <span>Sign: ____________</span>
          <span>
            Name: <strong className="underline">{roster.preparedBy.name || '________________'}</strong>
          </span>
          <span>
            ID: <strong className="underline font-mono">{roster.preparedBy.id || '________'}</strong>
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-bold">Approved By:</span>
          <span>Sign: ____________</span>
          <span>Name: {roster.approvedBy.name || '________________'}</span>
          <span>ID: {roster.approvedBy.id || '________'}</span>
        </div>
      </div>
    </div>
  );
};
