import React from 'react';
import { Lock, Unlock, Wrench, X } from 'lucide-react';
import { Nurse, SHIFT_META, ShiftCode } from '../types/roster';

interface Props {
  nurse: Nurse;
  day: number;
  currentCode: ShiftCode;
  isLocked: boolean;
  onSelect: (code: ShiftCode, lock: boolean) => void;
  onTriggerRepair?: () => void;
  onClose: () => void;
}

const WORKING_CODES: Exclude<ShiftCode, ''>[] = ['M', 'E', 'N', 'G'];
const OFF_CODES: Exclude<ShiftCode, ''>[] = ['O', 'PH'];
const LEAVE_CODES: Exclude<ShiftCode, ''>[] = ['PL', 'SL', 'ML', 'A', 'HD', 'WL', 'CO'];

export const ShiftPickerSheet: React.FC<Props> = ({
  nurse,
  day,
  currentCode,
  isLocked,
  onSelect,
  onTriggerRepair,
  onClose,
}) => {
  const [lockOnSave, setLockOnSave] = React.useState(isLocked);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 no-print">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50">
          <div>
            <h3 className="font-semibold text-slate-900 text-base">
              {nurse.name} <span className="text-xs font-normal text-slate-500">({nurse.tier})</span>
            </h3>
            <p className="text-xs text-slate-500">
              Day {day} • Current: <span className="font-semibold">{currentCode || 'Unassigned'}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-200 text-slate-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Lock Toggle */}
          <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 text-sm text-slate-700">
              {lockOnSave ? <Lock className="w-4 h-4 text-teal-700" /> : <Unlock className="w-4 h-4 text-slate-400" />}
              <span>Pin / Lock cell (keep during Auto-Generate)</span>
            </div>
            <input
              type="checkbox"
              checked={lockOnSave}
              onChange={(e) => setLockOnSave(e.target.checked)}
              className="w-5 h-5 accent-teal-700"
            />
          </div>

          {/* Working Shifts */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Working Shifts</p>
            <div className="grid grid-cols-2 gap-2">
              {WORKING_CODES.map((code) => {
                const meta = SHIFT_META[code];
                const active = currentCode === code;
                return (
                  <button
                    key={code}
                    onClick={() => onSelect(code, lockOnSave)}
                    className={`flex flex-col items-start p-3 rounded-xl border text-left transition ${
                      active ? 'ring-2 ring-teal-600 ' + meta.colorClass : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${meta.colorClass}`}>{code}</span>
                      <span className="font-medium text-sm text-slate-900">{meta.label}</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1">{meta.timing}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Off & Holiday */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Off & Holiday</p>
            <div className="grid grid-cols-2 gap-2">
              {OFF_CODES.map((code) => {
                const meta = SHIFT_META[code];
                const active = currentCode === code;
                return (
                  <button
                    key={code}
                    onClick={() => onSelect(code, lockOnSave)}
                    className={`flex items-center gap-2 p-3 rounded-xl border text-left ${
                      active ? 'ring-2 ring-teal-600 ' + meta.colorClass : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${meta.colorClass}`}>{code}</span>
                    <span className="font-medium text-sm text-slate-900">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Leaves */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Leaves & Special (Auto-locks)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {LEAVE_CODES.map((code) => {
                const meta = SHIFT_META[code];
                const active = currentCode === code;
                return (
                  <button
                    key={code}
                    onClick={() => onSelect(code, true)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-left ${
                      active ? 'ring-2 ring-teal-600 ' + meta.colorClass : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${meta.colorClass}`}>{code}</span>
                    <span className="font-medium text-xs text-slate-900">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clear + Repair */}
          <div className="flex gap-2 pt-2 border-t border-slate-200">
            <button
              onClick={() => onSelect('', false)}
              className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-100"
            >
              Clear Cell
            </button>
            {onTriggerRepair && (currentCode === 'M' || currentCode === 'E' || currentCode === 'N') && (
              <button
                onClick={onTriggerRepair}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 text-white text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-amber-700"
              >
                <Wrench className="w-4 h-4" />
                Sudden Leave?
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
