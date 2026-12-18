import React, { useState } from 'react';
import { RotateCcw, Trash2, UserPlus } from 'lucide-react';
import {
  AssetTask,
  AvailabilitySchedule,
  AvailabilityType,
  Designer,
} from '../types/studio';
import {
  getDesignerDayAvailability,
  getEffectiveCapacityHours,
} from '../utils/distributor';
import { makeDayKey } from '../utils/pathParser';

interface TeamCapacityViewProps {
  designers: Designer[];
  tasks: AssetTask[];
  schedule: AvailabilitySchedule;
  activeYear: string;
  activeMonthFolder: string;
  activeDayFolder: string;
  onUpdateDesigner: (id: string, patch: Partial<Designer>) => void;
  onAddDesigner: (name: string, role: string, dailyCapacityHours: number) => void;
  onRemoveDesigner: (id: string) => void;
  onRestoreDesigner: (id: string) => void;
  onSetAvailability: (designerId: string, type: AvailabilityType, customHours?: number) => void;
}

export function TeamCapacityView({
  designers,
  tasks,
  schedule,
  activeYear,
  activeMonthFolder,
  activeDayFolder,
  onUpdateDesigner,
  onAddDesigner,
  onRemoveDesigner,
  onRestoreDesigner,
  onSetAvailability,
}: TeamCapacityViewProps) {
  const dayKey = makeDayKey(activeYear, activeMonthFolder, activeDayFolder);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Brand & Vector Designer');
  const [newHours, setNewHours] = useState(8);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const activeDesigners = designers.filter((d) => !d.isArchived);
  const archivedDesigners = designers.filter((d) => d.isArchived);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddDesigner(
      trimmed,
      newRole.trim() || 'Brand Designer',
      Math.max(1, Math.min(14, Number(newHours) || 8))
    );
    setNewName('');
    setNewHours(8);
  };

  const designerToRemove = confirmRemoveId
    ? activeDesigners.find((d) => d.id === confirmRemoveId) ?? null
    : null;
  const openTasksForRemoval = designerToRemove
    ? tasks.filter(
        (t) =>
          t.assignedTo === designerToRemove.id && t.status !== 'completed'
      ).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Add Designer Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add Designer to Team
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Scale your team up or down anytime. New designers appear immediately on the Daily Distribution board.
            </p>
          </div>
          <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
            {activeDesigners.length} active designer{activeDesigners.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={handleAddSubmit}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Designer Name
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`e.g. Designer ${activeDesigners.length + 1}`}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Role / Specialty
            </label>
            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Logo & Vector Specialist"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Daily Hrs
            </label>
            <input
              type="number"
              min={1}
              max={14}
              step={0.5}
              value={newHours}
              onChange={(e) => setNewHours(Number(e.target.value) || 8)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Designer</span>
            </button>
          </div>
        </form>
      </div>

      {/* Active Team Roster Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Team Roster & Daily Capacity
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Customize each designer&apos;s name, specialty, and standard daily hours. Availability below applies to{' '}
              <span className="font-mono text-slate-700">
                {activeYear} / {activeMonthFolder} / {activeDayFolder}
              </span>.
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 pr-4">Designer Name</th>
                <th className="py-2.5 px-3">Role / Specialty</th>
                <th className="py-2.5 px-3 text-right">Standard Hrs</th>
                <th className="py-2.5 px-3">Selected Day Status</th>
                <th className="py-2.5 px-3 text-right">Day Capacity</th>
                <th className="py-2.5 px-3 text-right">All-Time Archive</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeDesigners.map((designer) => {
                const entry = getDesignerDayAvailability(designer, schedule, dayKey);
                const dayCap = getEffectiveCapacityHours(designer, entry);
                const allMine = tasks.filter((t) => t.assignedTo === designer.id);
                const completedMine = allMine.filter((t) => t.status === 'completed');
                const totalHoursHandled = allMine.reduce((s, t) => s + t.hourTier, 0);
                const cannotRemoveLast = activeDesigners.length <= 1;

                return (
                  <tr key={designer.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <input
                        type="text"
                        value={designer.name}
                        onChange={(e) =>
                          onUpdateDesigner(designer.id, {
                            name: e.target.value,
                            initials: e.target.value
                              .split(/\s+/)
                              .map((w) => w[0] ?? '')
                              .join('')
                              .slice(0, 2)
                              .toUpperCase(),
                          })
                        }
                        className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={designer.role}
                        onChange={(e) =>
                          onUpdateDesigner(designer.id, { role: e.target.value })
                        }
                        className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min={1}
                        max={14}
                        step={0.5}
                        value={designer.dailyCapacityHours}
                        onChange={(e) =>
                          onUpdateDesigner(designer.id, {
                            dailyCapacityHours: Math.max(
                              1,
                              Math.min(14, Number(e.target.value) || 8)
                            ),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        {(['full', 'half', 'leave'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onSetAvailability(designer.id, mode)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              entry.type === mode
                                ? mode === 'leave'
                                  ? 'bg-red-600 text-white shadow-sm'
                                  : mode === 'half'
                                  ? 'bg-amber-600 text-white shadow-sm'
                                  : 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {mode === 'full' ? 'Full Day' : mode === 'half' ? 'Half Day' : 'On Leave'}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {dayCap}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {completedMine.length}/{allMine.length} done · {totalHoursHandled}h
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        disabled={cannotRemoveLast}
                        onClick={() => setConfirmRemoveId(designer.id)}
                        title={
                          cannotRemoveLast
                            ? 'At least 1 active designer is required'
                            : `Remove ${designer.name}`
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-35 disabled:hover:bg-transparent transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Former / Archived Designers (if any) */}
      {archivedDesigners.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Former Designers ({archivedDesigners.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Kept to preserve completed tasks and Neki History attribution. Restore anyone to active duty anytime.
          </p>
          <div className="mt-3 divide-y divide-slate-200">
            {archivedDesigners.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">{d.name}</span>
                  <span className="ml-2 text-slate-500">· {d.role}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreDesigner(d.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                  <span>Restore to Team</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Distribution Rules Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Distribution & Neki Rules
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs text-slate-600 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <p className="font-semibold text-slate-900">Manual Neki Handover</p>
            <p className="mt-1">
              When someone goes on Leave or Half Day after tasks are assigned, their open tickets stay in place so you can manually mark and assign them as Neki.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <p className="font-semibold text-slate-900">Scaling Up or Down</p>
            <p className="mt-1">
              Adding or removing designers updates daily capacity immediately. Open tickets from removed designers return to the Unassigned Queue while past history stays intact.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <p className="font-semibold text-slate-900">Heavy-First Fair Balancing</p>
            <p className="mt-1">
              Tickets from 5 Hour down to 1 Hour folders are allocated to whichever active, available designer currently has the lowest utilization percentage.
            </p>
          </div>
        </div>
      </div>

      {/* Confirm Removal Modal */}
      {designerToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Remove {designerToRemove.name}?
            </h2>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {openTasksForRemoval > 0
                ? `${designerToRemove.name} currently has ${openTasksForRemoval} open ticket${
                    openTasksForRemoval === 1 ? '' : 's'
                  }. Those open tickets will move back to the Unassigned Queue so you can distribute them.`
                : `${designerToRemove.name} has no open tickets.`}
              {' '}Completed tasks and Neki History records will remain preserved.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveId(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemoveDesigner(designerToRemove.id);
                  setConfirmRemoveId(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Remove Designer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
