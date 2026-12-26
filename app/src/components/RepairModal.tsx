import React from 'react';
import { AlertTriangle, CheckCircle2, Wrench, X } from 'lucide-react';
import { Nurse, RepairOption, ShiftCode } from '../types/roster';

interface Props {
  absentNurse: Nurse;
  day: number;
  neededShift: 'M' | 'E' | 'N';
  leaveCode: ShiftCode;
  options: RepairOption[];
  onSelectLeaveCode: (code: 'SL' | 'A' | 'PL' | 'WL' | 'ML') => void;
  onApply: (option: RepairOption) => void;
  onClose: () => void;
}

export const RepairModal: React.FC<Props> = ({
  absentNurse,
  day,
  neededShift,
  leaveCode,
  options,
  onSelectLeaveCode,
  onApply,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 no-print">
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-amber-50">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Dynamic Repair Mode</h3>
              <p className="text-xs text-slate-600">
                {absentNurse.name} off on Day {day} (needs {neededShift} cover)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-amber-100 text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Choose Leave Code */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              1. Mark {absentNurse.name} as:
            </p>
            <div className="flex flex-wrap gap-2">
              {(['SL', 'A', 'PL', 'WL', 'ML'] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => onSelectLeaveCode(code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    leaveCode === code
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {/* Ranked Options */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              2. Pick Minimal-Disruption Cover ({options.length} options found)
            </p>
            {options.length === 0 ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                No automatic cover found without breaking a hard rule (e.g. N → M). You can adjust manually in the grid.
              </div>
            ) : (
              <div className="space-y-2.5">
                {options.map((opt) => (
                  <div
                    key={opt.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-teal-500 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mb-1 ${
                            opt.strategy === 'OPTION_B_CALL_FROM_OFF'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {opt.strategy === 'OPTION_B_CALL_FROM_OFF' ? 'Option B: Call from Off' : 'Option C: Shift Swap'}
                        </span>
                        <h4 className="font-semibold text-sm text-slate-900">{opt.title}</h4>
                        <p className="text-xs text-slate-600 mt-0.5">{opt.summary}</p>
                      </div>
                      <button
                        onClick={() => onApply(opt)}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold flex items-center gap-1 hover:bg-teal-800"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Apply
                      </button>
                    </div>
                    {opt.warnings.length > 0 && (
                      <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-100/70 px-2 py-1 rounded-lg">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{opt.warnings.join(' • ')}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
