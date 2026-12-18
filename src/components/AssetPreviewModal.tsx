import { useEffect, useState } from 'react';
import { Download, FileText, Trash2, X } from 'lucide-react';
import { AssetTask, Designer, HourTier, TaskStatus } from '../types/studio';
import { HOUR_TIERS, formatBytes } from '../utils/pathParser';
import { getMediaRecord } from '../utils/storage';

interface AssetPreviewModalProps {
  task: AssetTask | null;
  thumbnail?: string;
  designers: Designer[];
  onClose: () => void;
  onSaveTask: (taskId: string, patch: Partial<AssetTask>) => void;
  onDeleteTask: (taskId: string) => void;
}

export function AssetPreviewModal({
  task,
  thumbnail,
  designers,
  onClose,
  onSaveTask,
  onDeleteTask,
}: AssetPreviewModalProps) {
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState('');
  const [hourTier, setHourTier] = useState<HourTier>(1);
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [status, setStatus] = useState<TaskStatus>('unassigned');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setClientName(task.clientName);
    setTagsText(task.tags.join(', '));
    setNotes(task.notes);
    setHourTier(task.hourTier);
    setAssignedTo(task.assignedTo ?? '');
    setStatus(task.status);

    let revoked = false;
    let localUrl: string | null = null;
    getMediaRecord(task.id).then((rec) => {
      if (revoked) return;
      if (rec?.blob) {
        localUrl = URL.createObjectURL(rec.blob);
        setObjectUrl(localUrl);
      } else {
        setObjectUrl(null);
      }
    });

    return () => {
      revoked = true;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [task]);

  if (!task) return null;

  const handleSave = () => {
    const parsedTags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const nextAssigned = assignedTo || null;
    const nextStatus: TaskStatus = !nextAssigned
      ? 'unassigned'
      : status === 'unassigned'
      ? 'pending'
      : status;

    const pathSegments = task.relativePath.split('/');
    if (pathSegments.length >= 2) {
      pathSegments[pathSegments.length - 2] = `${hourTier} Hour`;
    }

    onSaveTask(task.id, {
      title: title.trim() || task.fileName,
      clientName: clientName.trim(),
      tags: parsedTags,
      notes: notes.trim(),
      hourTier,
      hourFolder: `${hourTier} Hour`,
      relativePath: pathSegments.join('/'),
      assignedTo: nextAssigned,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? task.completedAt ?? new Date().toISOString() : null,
    });
    onClose();
  };

  const handleDownloadOriginal = () => {
    const source = objectUrl || thumbnail;
    if (!source) return;
    const a = document.createElement('a');
    a.href = source;
    a.download = task.fileName;
    a.click();
  };

  const previewSource = objectUrl || thumbnail;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold text-slate-900">
              {task.fileName}
            </h2>
            <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
              {task.relativePath} · {formatBytes(task.fileSize)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close asset detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-2">
          {/* Preview Pane */}
          <div className="flex flex-col items-center justify-center border-b border-slate-200 bg-slate-50 p-6 md:border-b-0 md:border-r">
            {task.format === 'pdf' && objectUrl ? (
              <object
                data={objectUrl}
                type="application/pdf"
                className="h-80 w-full rounded-lg border border-slate-200 bg-white"
              >
                <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
                  <FileText className="h-10 w-10 text-slate-400" />
                  <p className="mt-2 font-medium text-slate-700">{task.fileName}</p>
                  <p className="mt-1">PDF preview is stored locally.</p>
                </div>
              </object>
            ) : previewSource ? (
              <img
                src={previewSource}
                alt={task.title}
                referrerPolicy="no-referrer"
                className="max-h-80 w-full rounded-lg border border-slate-200 bg-white object-contain p-3"
              />
            ) : (
              <div className="flex h-64 w-full flex-col items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                <FileText className="h-10 w-10" />
                <span className="mt-2 font-mono text-xs font-semibold uppercase text-slate-600">
                  {task.format} Asset
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  Indexed path recorded locally
                </span>
              </div>
            )}

            {(objectUrl || thumbnail) && (
              <button
                type="button"
                onClick={handleDownloadOriginal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Local Copy</span>
              </button>
            )}
          </div>

          {/* Metadata & Assignment Form */}
          <div className="space-y-4 p-6">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Asset Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Client / Brand
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Acme Coffee"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Effort Folder
                </label>
                <select
                  value={hourTier}
                  onChange={(e) => setHourTier(Number(e.target.value) as HourTier)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {HOUR_TIERS.map((h) => (
                    <option key={h} value={h}>
                      {h} Hour
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Designer
                </label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {designers
                    .filter((d) => !d.isArchived || d.id === assignedTo)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Task Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="unassigned">Unassigned</option>
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Search Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="logo, vector, packaging, monochrome"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Production Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Brief details, bleed specs, color codes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {task.nekiHistory && task.nekiHistory.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  Neki Transfer History
                </p>
                <div className="mt-2 space-y-1.5">
                  {task.nekiHistory.map((entry) => {
                    const fromName =
                      designers.find((d) => d.id === entry.fromDesignerId)?.name ??
                      entry.fromDesignerId;
                    const toName =
                      designers.find((d) => d.id === entry.toDesignerId)?.name ??
                      entry.toDesignerId;
                    return (
                      <div
                        key={entry.id}
                        className="border-t border-slate-200/80 pt-1.5 first:border-t-0 first:pt-0 text-[11px] text-slate-600"
                      >
                        <p className="font-medium text-slate-800">
                          {fromName} → {toName} ·{' '}
                          <span className="capitalize">{entry.reason}</span>
                        </p>
                        {entry.note && <p className="text-slate-500">{entry.note}</p>}
                        <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                          Transferred {new Date(entry.transferredAt).toLocaleString()}
                          {entry.completedAt
                            ? ` · Completed ${new Date(entry.completedAt).toLocaleString()}`
                            : ''}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              onDeleteTask(task.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Remove from Index</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
