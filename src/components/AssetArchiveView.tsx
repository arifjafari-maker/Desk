import { useMemo, useState } from 'react';
import { Download, FileText, Grid2X2, List, Search, Upload } from 'lucide-react';
import { AssetTask, Designer, FileFormat, HourTier, TaskStatus } from '../types/studio';
import { HOUR_TIERS, MONTHS, YEARS, formatBytes } from '../utils/pathParser';

interface AssetArchiveViewProps {
  tasks: AssetTask[];
  thumbnails: Record<string, string>;
  designers: Designer[];
  onSelectTask: (task: AssetTask) => void;
  onExportCsv: (filtered: AssetTask[]) => void;
  onOpenImport: () => void;
}

const FORMATS: FileFormat[] = ['jpg', 'jpeg', 'png', 'svg', 'pdf', 'webp'];

export function AssetArchiveView({
  tasks,
  thumbnails,
  designers,
  onSelectTask,
  onExportCsv,
  onOpenImport,
}: AssetArchiveViewProps) {
  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<HourTier | 'all'>('all');
  const [formatFilter, setFormatFilter] = useState<FileFormat | 'all'>('all');
  const [designerFilter, setDesignerFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'table'>('grid');

  const designerMap = useMemo(
    () => new Map(designers.map((d) => [d.id, d.name])),
    [designers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (yearFilter !== 'all' && t.year !== yearFilter) return false;
        if (monthFilter !== 'all' && t.monthFolder !== monthFilter) return false;
        if (tierFilter !== 'all' && t.hourTier !== tierFilter) return false;
        if (formatFilter !== 'all' && t.format !== formatFilter) return false;
        if (designerFilter === 'unassigned' && t.assignedTo !== null) return false;
        if (
          designerFilter !== 'all' &&
          designerFilter !== 'unassigned' &&
          t.assignedTo !== designerFilter
        )
          return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;

        if (!q) return true;
        const assigneeName = t.assignedTo ? (designerMap.get(t.assignedTo) ?? '') : '';
        const haystack = [
          t.title,
          t.fileName,
          t.clientName,
          t.relativePath,
          t.notes,
          assigneeName,
          ...t.tags,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    tasks,
    query,
    yearFilter,
    monthFilter,
    tierFilter,
    formatFilter,
    designerFilter,
    statusFilter,
    designerMap,
  ]);

  const totalHours = filtered.reduce((s, t) => s + t.hourTier, 0);

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by logo name, client, tag, designer, or folder path..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                aria-label="Grid view"
                className={`rounded-md p-1.5 transition-colors ${
                  layoutMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Grid2X2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('table')}
                aria-label="Table view"
                className={`rounded-md p-1.5 transition-colors ${
                  layoutMode === 'table'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onExportCsv(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Years</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Months</option>
            {MONTHS.map((m) => (
              <option key={m.folder} value={m.folder}>
                {m.folder}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by effort hour tier"
            value={tierFilter}
            onChange={(e) =>
              setTierFilter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as HourTier))
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Hours</option>
            {HOUR_TIERS.map((h) => (
              <option key={h} value={h}>
                {h} Hour
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by file format"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as FileFormat | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Formats</option>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by designer"
            value={designerFilter}
            onChange={(e) => setDesignerFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Designers</option>
            <option value="unassigned">Unassigned</option>
            {designers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="unassigned">Unassigned</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <span className="ml-auto font-mono text-xs text-slate-500 tabular-nums">
            {filtered.length} assets · {totalHours}h total
          </span>
        </div>
      </div>

      {/* Results Area */}
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <FileText className="h-9 w-9 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
            Your local asset archive is empty
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            Every folder or ticket you import for daily distribution is automatically indexed here with full-text search across filenames, clients, tags, and dates.
          </p>
          <button
            type="button"
            onClick={onOpenImport}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Assets</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No assets match your current search or filters.
        </div>
      ) : layoutMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((task) => {
            const thumb = thumbnails[task.id];
            const assignee = task.assignedTo
              ? designerMap.get(task.assignedTo) ?? 'Assigned'
              : 'Unassigned';
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onSelectTask(task)}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-slate-300 transition-colors"
              >
                <div className="flex h-32 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={task.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-2"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-slate-400">
                      <FileText className="h-7 w-7" />
                      <span className="mt-1 font-mono text-xs font-semibold uppercase text-slate-500">
                        {task.format}
                      </span>
                    </div>
                  )}
                </div>
                <p className="mt-2.5 truncate text-sm font-semibold text-slate-900">
                  {task.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {task.clientName || 'No client'} · {assignee}
                </p>
                <p className="mt-1 truncate font-mono text-[11px] text-slate-400 tabular-nums">
                  {task.year}/{task.monthFolder}/{task.dayFolder} · {task.hourTier}h
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pl-4 pr-3 font-medium">Asset</th>
                <th className="py-2.5 px-3 font-medium">Client</th>
                <th className="py-2.5 px-3 font-medium">Date Folder</th>
                <th className="py-2.5 px-3 font-medium text-right">Effort</th>
                <th className="py-2.5 px-3 font-medium">Format</th>
                <th className="py-2.5 px-3 font-medium">Designer</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 pl-3 pr-4 font-medium text-right">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((task) => {
                const assignee = task.assignedTo
                  ? designerMap.get(task.assignedTo) ?? 'Assigned'
                  : 'Unassigned';
                return (
                  <tr
                    key={task.id}
                    onClick={() => onSelectTask(task)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900">
                      <div className="max-w-[220px] truncate">{task.title}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {task.clientName || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {task.year} / {task.monthFolder} / {task.dayFolder}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {task.hourTier}h
                    </td>
                    <td className="py-2.5 px-3 font-mono uppercase text-slate-600">
                      {task.format}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {assignee}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-700 whitespace-nowrap">
                      {task.status.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatBytes(task.fileSize)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
