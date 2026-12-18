import { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { AssetTask, Designer, NekiReason, NekiTransfer } from '../types/studio';
import { MONTHS } from '../utils/pathParser';

interface NekiHistoryViewProps {
  tasks: AssetTask[];
  designers: Designer[];
  onSelectTask: (task: AssetTask) => void;
}

interface FlatNekiRow {
  transfer: NekiTransfer;
  task: AssetTask;
  isLatestTransfer: boolean;
}

const REASON_LABEL: Record<NekiReason, string> = {
  leave: 'On Leave',
  half: 'Half Day',
  manual: 'Manual Cover',
};

export function NekiHistoryView({
  tasks,
  designers,
  onSelectTask,
}: NekiHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [fromFilter, setFromFilter] = useState<string>('all');
  const [toFilter, setToFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [completionFilter, setCompletionFilter] = useState<'all' | 'completed' | 'active'>('all');

  const designerMap = useMemo(
    () => new Map(designers.map((d) => [d.id, d.name])),
    [designers]
  );

  const allNekiRows = useMemo<FlatNekiRow[]>(() => {
    const rows: FlatNekiRow[] = [];
    for (const task of tasks) {
      const history = task.nekiHistory ?? [];
      for (let i = 0; i < history.length; i++) {
        rows.push({
          transfer: history[i],
          task,
          isLatestTransfer: i === history.length - 1,
        });
      }
    }
    return rows.sort((a, b) =>
      b.transfer.transferredAt.localeCompare(a.transfer.transferredAt)
    );
  }, [tasks]);

  const designerScorecard = useMemo(() => {
    return designers.map((designer) => {
      // Neki tasks currently or historically taken by this designer (latest transfer to them)
      const takenLatest = allNekiRows.filter(
        (r) => r.isLatestTransfer && r.transfer.toDesignerId === designer.id
      );
      const completedTaken = takenLatest.filter(
        (r) => r.task.status === 'completed' && r.task.assignedTo === designer.id
      );
      const activeTaken = takenLatest.filter(
        (r) => r.task.status !== 'completed' && r.task.assignedTo === designer.id
      );
      const completedHours = completedTaken.reduce((s, r) => s + r.task.hourTier, 0);
      const activeHours = activeTaken.reduce((s, r) => s + r.task.hourTier, 0);

      // Tasks originally belonging to this designer that teammates covered
      const coveredForMe = allNekiRows.filter(
        (r) => r.isLatestTransfer && r.transfer.fromDesignerId === designer.id
      );
      const coveredCompleted = coveredForMe.filter(
        (r) => r.task.status === 'completed'
      ).length;

      return {
        designer,
        completedCount: completedTaken.length,
        completedHours,
        activeCount: activeTaken.length,
        activeHours,
        coveredCount: coveredForMe.length,
        coveredCompleted,
      };
    });
  }, [designers, allNekiRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNekiRows.filter((row) => {
      if (fromFilter !== 'all' && row.transfer.fromDesignerId !== fromFilter) return false;
      if (toFilter !== 'all' && row.transfer.toDesignerId !== toFilter) return false;
      if (monthFilter !== 'all' && row.task.monthFolder !== monthFilter) return false;

      const isCompleted =
        row.task.status === 'completed' &&
        row.task.assignedTo === row.transfer.toDesignerId;

      if (completionFilter === 'completed' && !isCompleted) return false;
      if (completionFilter === 'active' && isCompleted) return false;

      if (!q) return true;
      const fromName = designerMap.get(row.transfer.fromDesignerId) ?? '';
      const toName = designerMap.get(row.transfer.toDesignerId) ?? '';
      const haystack = [
        row.task.title,
        row.task.fileName,
        row.task.clientName,
        row.transfer.note ?? '',
        fromName,
        toName,
        row.task.dayFolder,
        row.task.monthFolder,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    allNekiRows,
    fromFilter,
    toFilter,
    monthFilter,
    completionFilter,
    query,
    designerMap,
  ]);

  const formatTimestamp = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Per-Designer Neki Scorecard */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Neki Summary by Designer
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tracks who stepped in to complete work for teammates who were on leave or half day.
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Designer</th>
                <th className="py-2.5 px-4 text-right font-medium">Neki Completed</th>
                <th className="py-2.5 px-4 text-right font-medium">Hours Helped (Done)</th>
                <th className="py-2.5 px-4 text-right font-medium">Neki In Queue</th>
                <th className="py-2.5 pl-4 text-right font-medium">Own Work Covered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {designerScorecard.map((row) => (
                <tr key={row.designer.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">{row.designer.name}</p>
                    <p className="text-[11px] text-slate-500">{row.designer.role}</p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                    {row.completedCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-900 tabular-nums">
                    {row.completedHours}h
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-amber-700 tabular-nums">
                    {row.activeCount} ({row.activeHours}h)
                  </td>
                  <td className="py-3 pl-4 text-right font-mono text-slate-600 tabular-nums">
                    {row.coveredCompleted}/{row.coveredCount} covered
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filter Toolbar & Audit Log */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Neki Transfer Log
            </h2>
            <p className="text-xs text-slate-500">
              Every manual Neki handover with original owner, covering designer, and completion time.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {filteredRows.length} transfer{filteredRows.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ticket, designer, or note..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by original designer"
            value={fromFilter}
            onChange={(e) => setFromFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">From: Any Designer</option>
            {designers.map((d) => (
              <option key={d.id} value={d.id}>
                From: {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by covering designer"
            value={toFilter}
            onChange={(e) => setToFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Covered By: Any</option>
            {designers.map((d) => (
              <option key={d.id} value={d.id}>
                Covered By: {d.name}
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
            aria-label="Filter by completion"
            value={completionFilter}
            onChange={(e) =>
              setCompletionFilter(e.target.value as 'all' | 'completed' | 'active')
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="active">Pending / In Progress</option>
          </select>
        </div>

        {allNekiRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 px-6 py-14 text-center">
            <History className="h-8 w-8 text-slate-400" />
            <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
              No Neki transfers recorded yet
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              When a designer goes on Leave or Half Day, click <span className="font-semibold text-slate-700">Mark Neki</span> on any of their tickets on the Daily Distribution board to assign it to a teammate and log it here.
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="rounded-lg border border-slate-200 px-6 py-10 text-center text-xs text-slate-500">
            No Neki transfers match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Date Folder</th>
                  <th className="py-2.5 px-3 font-medium">Ticket</th>
                  <th className="py-2.5 px-3 text-right font-medium">Effort</th>
                  <th className="py-2.5 px-3 font-medium">Original Designer</th>
                  <th className="py-2.5 px-3 font-medium">Covered By (Neki)</th>
                  <th className="py-2.5 px-3 font-medium">Reason</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Completed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map(({ transfer, task, isLatestTransfer }) => {
                  const fromName =
                    designerMap.get(transfer.fromDesignerId) ?? transfer.fromDesignerId;
                  const toName =
                    designerMap.get(transfer.toDesignerId) ?? transfer.toDesignerId;
                  const isDoneByCover =
                    isLatestTransfer &&
                    task.status === 'completed' &&
                    task.assignedTo === transfer.toDesignerId;

                  return (
                    <tr
                      key={transfer.id}
                      onClick={() => onSelectTask(task)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="py-2.5 pr-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {task.year} / {task.monthFolder} / {task.dayFolder}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-slate-900 max-w-[200px] truncate">
                          {task.title}
                        </p>
                        {transfer.note && (
                          <p className="text-[11px] text-slate-500 max-w-[200px] truncate">
                            {transfer.note}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {task.hourTier}h
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {fromName}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {toName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {REASON_LABEL[transfer.reason]}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={
                            isDoneByCover
                              ? 'font-medium text-emerald-700'
                              : isLatestTransfer
                              ? 'font-medium text-amber-700'
                              : 'text-slate-400'
                          }
                        >
                          {isDoneByCover
                            ? 'Completed'
                            : isLatestTransfer
                            ? task.status.replace('_', ' ')
                            : 'Reassigned later'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {isDoneByCover
                          ? formatTimestamp(transfer.completedAt ?? task.completedAt)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
