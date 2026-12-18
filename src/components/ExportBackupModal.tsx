import { useEffect, useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import { AssetTask } from '../types/studio';
import { MONTHS, YEARS, formatBytes } from '../utils/pathParser';

export interface ExportBackupOptions {
  scope: 'month' | 'all';
  year: string;
  monthFolder: string;
  includeThumbnails: boolean;
}

interface ExportBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: AssetTask[];
  thumbnails: Record<string, string>;
  defaultYear: string;
  defaultMonthFolder: string;
  onConfirmExport: (options: ExportBackupOptions) => Promise<void>;
}

export function ExportBackupModal({
  isOpen,
  onClose,
  tasks,
  thumbnails,
  defaultYear,
  defaultMonthFolder,
  onConfirmExport,
}: ExportBackupModalProps) {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [year, setYear] = useState(defaultYear);
  const [monthFolder, setMonthFolder] = useState(defaultMonthFolder);
  const [includeThumbnails, setIncludeThumbnails] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setYear(defaultYear);
      setMonthFolder(defaultMonthFolder);
    }
  }, [isOpen, defaultYear, defaultMonthFolder]);

  const selectedTasks = useMemo(() => {
    if (scope === 'all') return tasks;
    return tasks.filter((t) => t.year === year && t.monthFolder === monthFolder);
  }, [tasks, scope, year, monthFolder]);

  const stats = useMemo(() => {
    let totalHours = 0;
    let thumbCount = 0;
    let thumbBytes = 0;
    for (const t of selectedTasks) {
      totalHours += t.hourTier;
      const thumb = thumbnails[t.id];
      if (thumb) {
        thumbCount++;
        thumbBytes += thumb.length;
      }
    }
    const metadataBytes = selectedTasks.length * 480 + 1024;
    const estimatedBytes = metadataBytes + (includeThumbnails ? thumbBytes : 0);
    return {
      count: selectedTasks.length,
      totalHours,
      thumbCount,
      estimatedBytes,
    };
  }, [selectedTasks, thumbnails, includeThumbnails]);

  if (!isOpen) return null;

  const cleanMonthSlug = monthFolder.replace(/\.\s*/g, '-').replace(/\s+/g, '-');
  const suggestedFileName =
    scope === 'month'
      ? `snapdesk-${year}-${cleanMonthSlug}.json`
      : `snapdesk-full-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const handleConfirm = async () => {
    setIsExporting(true);
    try {
      await onConfirmExport({
        scope,
        year,
        monthFolder,
        includeThumbnails,
      });
      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Export JSON Backup
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Save a portable monthly archive (12 files per year) to any folder on your PC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close export modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Scope Selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Backup Scope
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setScope('month')}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'month'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly File (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Indexed Data
              </button>
            </div>
          </div>

          {/* Year & Month Selection */}
          {scope === 'month' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Year
                </label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Month Folder
                </label>
                <select
                  value={monthFolder}
                  onChange={(e) => setMonthFolder(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {MONTHS.map((m) => (
                    <option key={m.folder} value={m.folder}>
                      {m.folder}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Thumbnail Toggle */}
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeThumbnails}
              onChange={(e) => setIncludeThumbnails(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">
                Include image thumbnails in JSON
              </p>
              <p className="mt-0.5 text-slate-500">
                Allows teammates on any other PC to immediately see visual previews when opening this backup file.
              </p>
            </div>
          </label>

          {/* Summary Readout */}
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Suggested filename</span>
              <span className="font-mono font-medium text-slate-900">
                {suggestedFileName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Assets included</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {stats.count} tasks · {stats.totalHours}h
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Embedded thumbnails</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {includeThumbnails ? `${stats.thumbCount} images` : 'Excluded (metadata only)'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
              <span className="text-slate-500">Estimated file size</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatBytes(stats.estimatedBytes)}
              </span>
            </div>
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
            type="button"
            disabled={isExporting || stats.count === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Preparing...' : 'Choose Location & Save'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
