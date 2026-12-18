import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AssetTask, Designer, NekiReason } from '../types/studio';
import { DesignerDayLoad } from '../utils/distributor';

interface NekiAssignModalProps {
  task: AssetTask | null;
  designers: Designer[];
  designerLoads: DesignerDayLoad[];
  onClose: () => void;
  onConfirmNeki: (
    taskId: string,
    toDesignerId: string,
    reason: NekiReason,
    note: string
  ) => void;
}

export function NekiAssignModal({
  task,
  designers,
  designerLoads,
  onClose,
  onConfirmNeki,
}: NekiAssignModalProps) {
  const [toDesignerId, setToDesignerId] = useState('');
  const [reason, setReason] = useState<NekiReason>('leave');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!task) return;
    const fromLoad = designerLoads.find((l) => l.designer.id === task.assignedTo);
    if (fromLoad?.availability.type === 'half') {
      setReason('half');
    } else if (fromLoad?.availability.type === 'leave') {
      setReason('leave');
    } else {
      setReason('manual');
    }

    // Pre-select the available teammate with the lowest utilization
    const candidates = designerLoads
      .filter(
        (l) =>
          !l.designer.isArchived &&
          l.designer.id !== task.assignedTo &&
          l.capacityHours > 0
      )
      .sort((a, b) => a.utilizationRatio - b.utilizationRatio);
    setToDesignerId(
      candidates[0]?.designer.id ??
        designers.find((d) => !d.isArchived && d.id !== task.assignedTo)?.id ??
        ''
    );
    setNote('');
  }, [task, designerLoads, designers]);

  if (!task) return null;

  const fromDesigner = designers.find((d) => d.id === task.assignedTo);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!toDesignerId) return;
    onConfirmNeki(task.id, toDesignerId, reason, note.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Mark as Neki & Assign Cover
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Transfer this ticket manually and record Neki credit for the covering designer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Neki dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <p className="font-semibold text-slate-900">{task.title}</p>
            <p className="mt-1 font-mono text-slate-500 tabular-nums">
              {task.hourTier} Hour · {task.format.toUpperCase()} · Currently assigned to{' '}
              <span className="font-sans font-medium text-slate-800">
                {fromDesigner ? fromDesigner.name : 'Unassigned'}
              </span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Reason for Neki Transfer
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'leave', label: 'On Leave' },
                  { id: 'half', label: 'Half Day' },
                  { id: 'manual', label: 'Manual Cover' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReason(opt.id)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    reason === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Assign Neki To Designer
            </label>
            <div className="space-y-1.5">
              {designerLoads
                .filter((l) => l.designer.id !== task.assignedTo)
                .map((slot) => {
                  const selected = toDesignerId === slot.designer.id;
                  const freeHours = Math.max(0, slot.capacityHours - slot.assignedHours);
                  const statusLabel =
                    slot.availability.type === 'leave'
                      ? 'On Leave'
                      : slot.availability.type === 'half'
                      ? 'Half Day'
                      : 'Full Day';

                  return (
                    <label
                      key={slot.designer.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="nekiTarget"
                          value={slot.designer.id}
                          checked={selected}
                          onChange={() => setToDesignerId(slot.designer.id)}
                          className="h-3.5 w-3.5 text-blue-600 focus:ring-blue-600"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">
                            {slot.designer.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {statusLabel} · {slot.taskCount} tasks
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-medium text-slate-900">
                          {slot.assignedHours}h / {slot.capacityHours}h
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {slot.capacityHours === 0 ? 'Unavailable' : `${freeHours}h free`}
                        </p>
                      </div>
                    </label>
                  );
                })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Designer left at half day, urgent client delivery"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!toDesignerId}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Mark Neki & Assign
          </button>
        </div>
      </form>
    </div>
  );
}
