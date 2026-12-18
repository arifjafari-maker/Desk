import React, { useRef, useState } from 'react';
import { FolderOpen, Upload, X } from 'lucide-react';
import { HourTier } from '../types/studio';
import {
  HOUR_TIERS,
  MONTHS,
  YEARS,
  formatDayFolderName,
  getMonthInfo,
  parseMonthSegment,
} from '../utils/pathParser';
import { collectFilesFromDirectoryHandle, IngestFileEntry } from '../utils/fileProcessor';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  rootFolderName: string;
  defaultYear: string;
  defaultMonthFolder: string;
  defaultDayFolder: string;
  onIngest: (
    entries: IngestFileEntry[],
    context: {
      year: string;
      monthFolder: string;
      dayFolder: string;
      hourTier: HourTier;
      autoDistribute: boolean;
    }
  ) => Promise<void>;
}

export function ImportModal({
  isOpen,
  onClose,
  rootFolderName,
  defaultYear,
  defaultMonthFolder,
  defaultDayFolder,
  onIngest,
}: ImportModalProps) {
  const [year, setYear] = useState(defaultYear);
  const [monthFolder, setMonthFolder] = useState(defaultMonthFolder);
  const [dayFolder, setDayFolder] = useState(defaultDayFolder);
  const [hourTier, setHourTier] = useState<HourTier>(1);
  const [autoDistribute, setAutoDistribute] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const monthMeta = parseMonthSegment(monthFolder) ?? MONTHS[0];
  const monthInfo = getMonthInfo(monthMeta.num, year);
  const dayOptions = Array.from({ length: monthInfo.days }, (_, idx) =>
    formatDayFolderName(idx + 1, monthInfo.short)
  );

  const handleMonthChange = (nextMonthFolder: string) => {
    setMonthFolder(nextMonthFolder);
    const nextMeta = parseMonthSegment(nextMonthFolder) ?? MONTHS[0];
    const currentDayNum = Number(dayFolder.match(/\d+/)?.[0] ?? 1);
    const nextInfo = getMonthInfo(nextMeta.num, year);
    const clampedDay = Math.min(currentDayNum, nextInfo.days);
    setDayFolder(formatDayFolderName(clampedDay, nextInfo.short));
  };

  const runIngest = async (entries: IngestFileEntry[]) => {
    if (entries.length === 0) return;
    setIsProcessing(true);
    setPickerNotice(null);
    try {
      await onIngest(entries, {
        year,
        monthFolder,
        dayFolder,
        hourTier,
        autoDistribute,
      });
      onClose();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFolderInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const entries: IngestFileEntry[] = Array.from(fileList).map((file) => ({
      file,
      relativePath:
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    }));
    e.target.value = '';
    await runIngest(entries);
  };

  const handleFilesInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const entries: IngestFileEntry[] = Array.from(fileList).map((file) => ({
      file,
      relativePath: file.name,
    }));
    e.target.value = '';
    await runIngest(entries);
  };

  const handleNativeDirectoryPicker = async () => {
    const win = window as Window & {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    };
    if (!win.showDirectoryPicker) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const handle = await win.showDirectoryPicker();
      setIsProcessing(true);
      const entries = await collectFilesFromDirectoryHandle(handle);
      await runIngest(entries);
    } catch (err) {
      setIsProcessing(false);
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Embedded frames block showDirectoryPicker; fall back transparently
      setPickerNotice(
        'Direct directory handle access is restricted in this frame; opening universal folder selector instead.'
      );
      folderInputRef.current?.click();
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const items = e.dataTransfer.items;
    const entries: IngestFileEntry[] = [];

    if (items && items.length > 0) {
      const walkEntry = async (fsEntry: FileSystemEntry, prefix = ''): Promise<void> => {
        if (fsEntry.isFile) {
          const file = await new Promise<File>((resolve, reject) => {
            (fsEntry as FileSystemFileEntry).file(resolve, reject);
          });
          entries.push({
            file,
            relativePath: prefix ? `${prefix}/${file.name}` : file.name,
          });
        } else if (fsEntry.isDirectory) {
          const reader = (fsEntry as FileSystemDirectoryEntry).createReader();
          const readAll = (): Promise<FileSystemEntry[]> =>
            new Promise((resolve, reject) => {
              const collected: FileSystemEntry[] = [];
              const nextBatch = () => {
                reader.readEntries((batch) => {
                  if (batch.length === 0) {
                    resolve(collected);
                  } else {
                    collected.push(...batch);
                    nextBatch();
                  }
                }, reject);
              };
              nextBatch();
            });
          const children = await readAll();
          const nextPrefix = prefix ? `${prefix}/${fsEntry.name}` : fsEntry.name;
          for (const child of children) {
            await walkEntry(child, nextPrefix);
          }
        }
      };

      const fsEntries: FileSystemEntry[] = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i].webkitGetAsEntry?.();
        if (entry) fsEntries.push(entry);
      }

      if (fsEntries.length > 0) {
        setIsProcessing(true);
        for (const entry of fsEntries) {
          await walkEntry(entry);
        }
        await runIngest(entries);
        return;
      }
    }

    const droppedFiles = Array.from(e.dataTransfer.files).map((file) => ({
      file,
      relativePath: file.name,
    }));
    await runIngest(droppedFiles);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Import Folders or Tickets
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Supports .jpg, .jpeg, .png, .svg, and .pdf files. Folder paths are auto-parsed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Folder Scan Option */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Scan Existing PC Folder Structure
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Select your <span className="font-mono text-slate-800">{rootFolderName}</span>,
                  year (<span className="font-mono">2027</span>), month (<span className="font-mono">001. Jan</span>), or day folder. Subfolders <span className="font-mono">1 Hour</span>–<span className="font-mono">5 Hour</span> are mapped automatically.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={folderInputRef}
                  type="file"
                  webkitdirectory=""
                  multiple
                  onChange={handleFolderInputChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleNativeDirectoryPicker}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>{isProcessing ? 'Scanning...' : 'Select Folder'}</span>
                </button>
              </div>
            </div>
            {pickerNotice && (
              <p className="mt-2 text-xs text-amber-700">{pickerNotice}</p>
            )}
          </div>

          {/* Fallback Context / Direct File Drop */}
          <div>
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Target Destination (Used for individual files or partial paths)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Any missing folder level in an imported path defaults to this destination.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Year</label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Month</label>
                <select
                  value={monthFolder}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {MONTHS.map((m) => (
                    <option key={m.folder} value={m.folder}>
                      {m.folder}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Day</label>
                <select
                  value={dayFolder}
                  onChange={(e) => setDayFolder(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {dayOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Default Effort
                </label>
                <select
                  value={hourTier}
                  onChange={(e) => setHourTier(Number(e.target.value) as HourTier)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {HOUR_TIERS.map((h) => (
                    <option key={h} value={h}>
                      {h} Hour
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-300 bg-white hover:border-slate-400'
              }`}
            >
              <input
                ref={filesInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.svg,.pdf,.webp"
                onChange={handleFilesInputChange}
                className="hidden"
              />
              <Upload className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                Drag and drop folders or ticket files here
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500">
                {rootFolderName}/{year}/{monthFolder}/{dayFolder}/{hourTier} Hour/
              </p>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => filesInputRef.current?.click()}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Browse Ticket Files
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoDistribute}
              onChange={(e) => setAutoDistribute(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>
              Automatically distribute newly imported tickets among available designers
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
