import React from 'react';
import { Download, Plus, Upload, UserCheck, UserX, X } from 'lucide-react';
import { ExperienceTier, Nurse, RosterRules, TIER_LABELS, TIER_ORDER } from '../types/roster';

interface Props {
  nurses: Nurse[];
  rules: RosterRules;
  hospitalName: string;
  hospitalAddress: string;
  accreditation: string;
  unit: string;
  publicHolidays: number[];
  preparedBy: { name: string; id: string };
  approvedBy: { name: string; id: string };
  onUpdateNurses: (nurses: Nurse[]) => void;
  onUpdateRules: (rules: RosterRules) => void;
  onUpdateMeta: (meta: {
    hospitalName?: string;
    hospitalAddress?: string;
    accreditation?: string;
    unit?: string;
    publicHolidays: number[];
    preparedBy: { name: string; id: string };
    approvedBy: { name: string; id: string };
  }) => void;
  onDownloadBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onClose: () => void;
}

export const StaffAndRulesModal: React.FC<Props> = ({
  nurses,
  rules,
  hospitalName,
  hospitalAddress,
  accreditation,
  unit,
  publicHolidays,
  preparedBy,
  approvedBy,
  onUpdateNurses,
  onUpdateRules,
  onUpdateMeta,
  onDownloadBackup,
  onRestoreBackup,
  onClose,
}) => {
  const [tab, setTab] = React.useState<'STAFF' | 'RULES' | 'BACKUP'>('STAFF');
  const [newName, setNewName] = React.useState('');
  const [newGlId, setNewGlId] = React.useState('');
  const [newTier, setNewTier] = React.useState<ExperienceTier>('0-1Y');
  const [phInput, setPhInput] = React.useState(publicHolidays.join(', '));

  React.useEffect(() => {
    setPhInput(publicHolidays.join(', '));
  }, [publicHolidays]);

  const addNurse = () => {
    if (!newName.trim()) return;
    const next: Nurse = {
      id: `n-${Date.now()}`,
      slNo: nurses.length + 1,
      name: newName.trim(),
      glId: newGlId.trim(),
      tier: newTier,
      isGeneralShiftDefault: false,
      active: true,
    };
    onUpdateNurses([...nurses, next]);
    setNewName('');
    setNewGlId('');
  };

  const updateNurse = (id: string, patch: Partial<Nurse>) => {
    onUpdateNurses(nurses.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 no-print">
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50">
          <h3 className="font-bold text-slate-900">Manage Staff, Rules & Backup</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-200 text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-white px-4">
          {(['STAFF', 'RULES', 'BACKUP'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition ${
                tab === t ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-500'
              }`}
            >
              {t === 'STAFF' ? `Staff (${nurses.length})` : t === 'RULES' ? 'Ward Rules' : 'Sheet & Backup'}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {tab === 'STAFF' && (
            <>
              {/* Add Nurse Form */}
              <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2">
                <p className="text-xs font-bold text-teal-900">Add New Joiner</p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="Nurse Name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  <input
                    type="text"
                    placeholder="GL ID (optional)"
                    value={newGlId}
                    onChange={(e) => setNewGlId(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as ExperienceTier)}
                    className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {TIER_ORDER.map((t) => (
                      <option key={t} value={t}>
                        {TIER_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={addNurse}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Nurse
                </button>
              </div>

              {/* Nurse List */}
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {nurses.map((n) => (
                  <div key={n.id} className="p-3 bg-white flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-[150px]">
                      <div className={`font-semibold text-sm ${!n.active ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {n.slNo}. {n.name}
                      </div>
                      <input
                        type="text"
                        placeholder="GL ID"
                        value={n.glId}
                        onChange={(e) => updateNurse(n.id, { glId: e.target.value })}
                        className="mt-1 px-2 py-0.5 text-xs border border-slate-200 rounded w-28"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={n.tier}
                        onChange={(e) => updateNurse(n.id, { tier: e.target.value as ExperienceTier })}
                        className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium bg-slate-50"
                      >
                        {TIER_ORDER.map((t) => (
                          <option key={t} value={t}>
                            {TIER_LABELS[t]}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => updateNurse(n.id, { isGeneralShiftDefault: !n.isGeneralShiftDefault })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                          n.isGeneralShiftDefault
                            ? 'bg-teal-100 text-teal-900 border-teal-300'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {n.isGeneralShiftDefault ? 'G-Shift: ON' : 'Rotating'}
                      </button>

                      <button
                        onClick={() => updateNurse(n.id, { active: !n.active })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 ${
                          n.active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {n.active ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                        {n.active ? 'Active' : 'Resigned'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'RULES' && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-2">
                {(['M', 'E', 'N'] as const).map((shift) => (
                  <div key={shift} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="font-bold text-slate-900">
                      {shift === 'M' ? 'Morning (8-2)' : shift === 'E' ? 'Evening (2-8)' : 'Night (8-8)'}
                    </div>
                    <label className="block text-xs text-slate-600">
                      Min Staff
                      <input
                        type="number"
                        inputMode="numeric"
                        value={rules.staffing[shift].min}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rules,
                            staffing: {
                              ...rules.staffing,
                              [shift]: { ...rules.staffing[shift], min: Number(e.target.value) || 0 },
                            },
                          })
                        }
                        className="mt-0.5 w-full px-2 py-1 rounded border border-slate-300 bg-white"
                      />
                    </label>
                    <label className="block text-xs text-slate-600">
                      Max Staff
                      <input
                        type="number"
                        inputMode="numeric"
                        value={rules.staffing[shift].max}
                        onChange={(e) =>
                          onUpdateRules({
                            ...rules,
                            staffing: {
                              ...rules.staffing,
                              [shift]: { ...rules.staffing[shift], max: Number(e.target.value) || 0 },
                            },
                          })
                        }
                        className="mt-0.5 w-full px-2 py-1 rounded border border-slate-300 bg-white"
                      />
                    </label>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
                <label className="text-xs text-slate-700">
                  Min Consecutive Nights
                  <input
                    type="number"
                    value={rules.nightRules.minConsecutive}
                    onChange={(e) =>
                      onUpdateRules({
                        ...rules,
                        nightRules: { ...rules.nightRules, minConsecutive: Number(e.target.value) || 1 },
                      })
                    }
                    className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Max Consecutive Nights
                  <input
                    type="number"
                    value={rules.nightRules.maxConsecutive}
                    onChange={(e) =>
                      onUpdateRules({
                        ...rules,
                        nightRules: { ...rules.nightRules, maxConsecutive: Number(e.target.value) || 1 },
                      })
                    }
                    className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Monthly Off Target (incl. Sun)
                  <input
                    type="number"
                    value={rules.offRules.monthlyOffTarget}
                    onChange={(e) =>
                      onUpdateRules({
                        ...rules,
                        offRules: { ...rules.offRules, monthlyOffTarget: Number(e.target.value) || 4 },
                      })
                    }
                    className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Max Consecutive Work Days
                  <input
                    type="number"
                    value={rules.offRules.maxConsecutiveWorkDays}
                    onChange={(e) =>
                      onUpdateRules({
                        ...rules,
                        offRules: { ...rules.offRules, maxConsecutiveWorkDays: Number(e.target.value) || 4 },
                      })
                    }
                    className="mt-1 w-full px-2 py-1.5 rounded border border-slate-300 bg-white"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'BACKUP' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Organization & Sheet Header (Printed on PDF / Excel)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="text-xs text-slate-700 font-medium">
                    Hospital / Organization Name
                    <input
                      type="text"
                      value={hospitalName}
                      placeholder="e.g. Fortis Escorts Heart Institute"
                      onChange={(e) =>
                        onUpdateMeta({ hospitalName: e.target.value, publicHolidays, preparedBy, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Unit / Ward Name
                    <input
                      type="text"
                      value={unit}
                      placeholder="e.g. PICU"
                      onChange={(e) =>
                        onUpdateMeta({ unit: e.target.value, publicHolidays, preparedBy, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Address / Location
                    <input
                      type="text"
                      value={hospitalAddress}
                      placeholder="e.g. Okhla Road, New Delhi-110025"
                      onChange={(e) =>
                        onUpdateMeta({ hospitalAddress: e.target.value, publicHolidays, preparedBy, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Accreditation / Subtitle
                    <input
                      type="text"
                      value={accreditation}
                      placeholder="e.g. An NABH & JCI Accredited Institute"
                      onChange={(e) =>
                        onUpdateMeta({ accreditation: e.target.value, publicHolidays, preparedBy, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Prepared By (Name)
                    <input
                      type="text"
                      value={preparedBy.name}
                      placeholder="e.g. Jaya Roy"
                      onChange={(e) =>
                        onUpdateMeta({ publicHolidays, preparedBy: { ...preparedBy, name: e.target.value }, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Prepared By (ID)
                    <input
                      type="text"
                      value={preparedBy.id}
                      placeholder="e.g. 107849"
                      onChange={(e) =>
                        onUpdateMeta({ publicHolidays, preparedBy: { ...preparedBy, id: e.target.value }, approvedBy })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm font-mono"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Approved By (Name)
                    <input
                      type="text"
                      value={approvedBy.name}
                      placeholder="Optional"
                      onChange={(e) =>
                        onUpdateMeta({ publicHolidays, preparedBy, approvedBy: { ...approvedBy, name: e.target.value } })
                      }
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                    />
                  </label>
                  <label className="text-xs text-slate-700 font-medium">
                    Public Holidays (day numbers)
                    <input
                      type="text"
                      value={phInput}
                      onChange={(e) => {
                        setPhInput(e.target.value);
                        const parsed = e.target.value
                          .split(',')
                          .map((s) => Number(s.trim()))
                          .filter((n) => n >= 1 && n <= 31);
                        onUpdateMeta({ publicHolidays: parsed, preparedBy, approvedBy });
                      }}
                      placeholder="e.g. 1, 26"
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm font-mono"
                    />
                  </label>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Phone Backup & Google Drive Export
                </p>
                <p className="text-xs text-slate-500">
                  All rosters are saved automatically on this phone. Download a backup file anytime to save to your
                  Downloads or Google Drive.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={onDownloadBackup}
                    className="px-4 py-2.5 rounded-xl bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" /> Download Backup (.json)
                  </button>
                  <label className="px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4" /> Restore Backup
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onRestoreBackup(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
