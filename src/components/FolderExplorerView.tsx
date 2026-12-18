import { useMemo, useState } from 'react';
import { ArrowUpRight, FileText, Folder, FolderOpen } from 'lucide-react';
import { AssetTask, Designer, HourTier } from '../types/studio';
import {
  HOUR_TIERS,
  MONTHS,
  YEARS,
  formatBytes,
  formatDayFolderName,
  getMonthInfo,
  parseMonthSegment,
} from '../utils/pathParser';

interface FolderExplorerViewProps {
  rootFolderName: string;
  tasks: AssetTask[];
  thumbnails: Record<string, string>;
  designers: Designer[];
  activeYear: string;
  activeMonthFolder: string;
  activeDayFolder: string;
  onJumpToDayBoard: (year: string, monthFolder: string, dayFolder: string) => void;
  onSelectTask: (task: AssetTask) => void;
  onOpenImport: () => void;
}

export function FolderExplorerView({
  rootFolderName,
  tasks,
  thumbnails,
  designers,
  activeYear,
  activeMonthFolder,
  activeDayFolder,
  onJumpToDayBoard,
  onSelectTask,
  onOpenImport,
}: FolderExplorerViewProps) {
  const [selectedYear, setSelectedYear] = useState(activeYear);
  const [selectedMonth, setSelectedMonth] = useState(activeMonthFolder);
  const [selectedDay, setSelectedDay] = useState(activeDayFolder);
  const [selectedHour, setSelectedHour] = useState<HourTier | 'all'>('all');

  const designerMap = useMemo(
    () => new Map(designers.map((d) => [d.id, d.name])),
    [designers]
  );

  const yearStats = useMemo(() => {
    const map = new Map<string, { count: number; hours: number }>();
    for (const t of tasks) {
      const prev = map.get(t.year) ?? { count: 0, hours: 0 };
      map.set(t.year, { count: prev.count + 1, hours: prev.hours + t.hourTier });
    }
    return map;
  }, [tasks]);

  const monthStats = useMemo(() => {
    const map = new Map<string, { count: number; hours: number }>();
    for (const t of tasks) {
      if (t.year !== selectedYear) continue;
      const prev = map.get(t.monthFolder) ?? { count: 0, hours: 0 };
      map.set(t.monthFolder, { count: prev.count + 1, hours: prev.hours + t.hourTier });
    }
    return map;
  }, [tasks, selectedYear]);

  const dayStats = useMemo(() => {
    const map = new Map<string, { count: number; hours: number }>();
    for (const t of tasks) {
      if (t.year !== selectedYear || t.monthFolder !== selectedMonth) continue;
      const prev = map.get(t.dayFolder) ?? { count: 0, hours: 0 };
      map.set(t.dayFolder, { count: prev.count + 1, hours: prev.hours + t.hourTier });
    }
    return map;
  }, [tasks, selectedYear, selectedMonth]);

  const monthMeta = parseMonthSegment(selectedMonth) ?? MONTHS[0];
  const monthInfo = getMonthInfo(monthMeta.num, selectedYear);
  const dayFolders = useMemo(
    () =>
      Array.from({ length: monthInfo.days }, (_, idx) =>
        formatDayFolderName(idx + 1, monthInfo.short)
      ),
    [monthInfo.days, monthInfo.short]
  );

  const dayTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.year === selectedYear &&
          t.monthFolder === selectedMonth &&
          t.dayFolder === selectedDay
      ),
    [tasks, selectedYear, selectedMonth, selectedDay]
  );

  const hourFilteredTasks = useMemo(
    () =>
      dayTasks
        .filter((t) => selectedHour === 'all' || t.hourTier === selectedHour)
        .sort((a, b) => b.hourTier - a.hourTier || a.fileName.localeCompare(b.fileName)),
    [dayTasks, selectedHour]
  );

  const handleSelectMonth = (monthFolder: string) => {
    setSelectedMonth(monthFolder);
    const meta = parseMonthSegment(monthFolder) ?? MONTHS[0];
    const info = getMonthInfo(meta.num, selectedYear);
    setSelectedDay(formatDayFolderName(1, info.short));
    setSelectedHour('all');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs text-slate-500">
            {rootFolderName} / {selectedYear} / {selectedMonth} / {selectedDay}
            {selectedHour !== 'all' ? ` / ${selectedHour} Hour` : ''}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Browse your mirrored folder structure across years, months, days, and effort subfolders.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onJumpToDayBoard(selectedYear, selectedMonth, selectedDay)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <span>Open in Daily Board</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column Folder Hierarchy Browser */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Year Column */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-2">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500">Year</p>
          <div className="space-y-1">
            {YEARS.map((y) => {
              const stat = yearStats.get(y);
              const active = selectedYear === y;
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setSelectedYear(y);
                    setSelectedHour('all');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono">
                    {active ? (
                      <FolderOpen className="h-3.5 w-3.5" />
                    ) : (
                      <Folder className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    {y}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {stat?.count ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Month Column */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-3">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500">Month</p>
          <div className="max-h-[460px] space-y-1 overflow-y-auto pr-1">
            {MONTHS.map((m) => {
              const stat = monthStats.get(m.folder);
              const active = selectedMonth === m.folder;
              return (
                <button
                  key={m.folder}
                  type="button"
                  onClick={() => handleSelectMonth(m.folder)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono">
                    {active ? (
                      <FolderOpen className="h-3.5 w-3.5" />
                    ) : (
                      <Folder className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    {m.folder}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {stat ? `${stat.count} · ${stat.hours}h` : '0'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Day Column */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-3">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500">Day Folder</p>
          <div className="max-h-[460px] space-y-1 overflow-y-auto pr-1">
            {dayFolders.map((d) => {
              const stat = dayStats.get(d);
              const active = selectedDay === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setSelectedDay(d);
                    setSelectedHour('all');
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : stat
                      ? 'text-slate-900 hover:bg-slate-100'
                      : 'text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono">
                    {active ? (
                      <FolderOpen className="h-3.5 w-3.5" />
                    ) : (
                      <Folder
                        className={`h-3.5 w-3.5 ${
                          stat ? 'text-blue-600' : 'text-slate-300'
                        }`}
                      />
                    )}
                    {d}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {stat ? `${stat.count} · ${stat.hours}h` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hour Buckets + Files Column */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <p className="text-xs font-semibold text-slate-900">
              Effort Subfolders ({dayTasks.length} files)
            </p>
            <button
              type="button"
              onClick={onOpenImport}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Add files
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSelectedHour('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedHour === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({dayTasks.length})
            </button>
            {HOUR_TIERS.map((h) => {
              const count = dayTasks.filter((t) => t.hourTier === h).length;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSelectedHour(h)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    selectedHour === h
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {h} Hour ({count})
                </button>
              );
            })}
          </div>

          <div className="mt-4 max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {hourFilteredTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400">
                No indexed files in this folder yet.
              </div>
            ) : (
              hourFilteredTasks.map((task) => {
                const thumb = thumbnails[task.id];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-2 text-left hover:border-slate-300 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={task.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain p-0.5"
                        />
                      ) : (
                        <FileText className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {task.title}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-500 tabular-nums">
                        {task.hourFolder} · {task.format.toUpperCase()} ·{' '}
                        {formatBytes(task.fileSize)}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {task.assignedTo
                          ? designerMap.get(task.assignedTo) ?? 'Assigned'
                          : 'Unassigned'}{' '}
                        · {task.status.replace('_', ' ')}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
