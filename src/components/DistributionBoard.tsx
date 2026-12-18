import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FileText,
  FolderPlus,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AssetTask,
  AvailabilitySchedule,
  AvailabilityType,
  Designer,
  HourTier,
  TaskStatus,
} from '../types/studio';
import {
  HOUR_TIERS,
  MONTHS,
  YEARS,
  formatBytes,
  formatDayFolderName,
  getMonthInfo,
  makeDayKey,
  parseMonthSegment,
} from '../utils/pathParser';
import { computeDesignerLoadsForDay } from '../utils/distributor';

interface DistributionBoardProps {
  tasks: AssetTask[];
  thumbnails: Record<string, string>;
  designers: Designer[];
  schedule: AvailabilitySchedule;
  rootFolderName: string;
  activeYear: string;
  activeMonthFolder: string;
  activeDayFolder: string;
  lastActionNotice: string | null;
  onChangeActiveDate: (year: string, monthFolder: string, dayFolder: string) => void;
  onSetAvailability: (designerId: string, type: AvailabilityType) => void;
  onDistributeUnassigned: () => void;
  onRebalanceAllPending: () => void;
  onReassignTask: (taskId: string, designerId: string | null) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onOpenNekiModal: (task: AssetTask) => void;
  onOpenImport: () => void;
  onLoadSampleDay: () => void;
  onSelectTask: (task: AssetTask) => void;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  unassigned: 'Unassigned',
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  unassigned: 'pending',
  pending: 'in_progress',
  in_progress: 'completed',
  completed: 'pending',
};

export function DistributionBoard({
  tasks,
  thumbnails,
  designers,
  schedule,
  rootFolderName,
  activeYear,
  activeMonthFolder,
  activeDayFolder,
  lastActionNotice,
  onChangeActiveDate,
  onSetAvailability,
  onDistributeUnassigned,
  onRebalanceAllPending,
  onReassignTask,
  onUpdateTaskStatus,
  onOpenNekiModal,
  onOpenImport,
  onLoadSampleDay,
  onSelectTask,
}: DistributionBoardProps) {
  const [tierFilter, setTierFilter] = useState<HourTier | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');

  const dayKey = makeDayKey(activeYear, activeMonthFolder, activeDayFolder);
  const monthMeta = parseMonthSegment(activeMonthFolder) ?? MONTHS[0];
  const monthInfo = getMonthInfo(monthMeta.num, activeYear);
  const dayOptions = useMemo(
    () =>
      Array.from({ length: monthInfo.days }, (_, idx) =>
        formatDayFolderName(idx + 1, monthInfo.short)
      ),
    [monthInfo.days, monthInfo.short]
  );

  const dayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.dayKey === dayKey)
        .sort((a, b) => b.hourTier - a.hourTier || a.fileName.localeCompare(b.fileName)),
    [tasks, dayKey]
  );

  const filteredDayTasks = useMemo(
    () =>
      dayTasks.filter((t) => {
        if (tierFilter !== 'all' && t.hourTier !== tierFilter) return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        return true;
      }),
    [dayTasks, tierFilter, statusFilter]
  );

  const unassignedTasks = useMemo(
    () => filteredDayTasks.filter((t) => !t.assignedTo),
    [filteredDayTasks]
  );

  const designerLoads = useMemo(
    () => computeDesignerLoadsForDay(tasks, designers, schedule, dayKey),
    [tasks, designers, schedule, dayKey]
  );

  const activeDesigners = useMemo(
    () => designers.filter((d) => !d.isArchived),
    [designers]
  );

  const laneGridColsClass =
    activeDesigners.length <= 1
      ? 'lg:grid-cols-1'
      : activeDesigners.length === 2
      ? 'lg:grid-cols-2'
      : activeDesigners.length === 3
      ? 'lg:grid-cols-3'
      : activeDesigners.length === 4
      ? 'lg:grid-cols-4'
      : 'lg:grid-cols-5';

  const totalDayHours = dayTasks.reduce((s, t) => s + t.hourTier, 0);
  const totalTeamCapacity = designerLoads.reduce((s, d) => s + d.capacityHours, 0);
  const totalUnassigned = dayTasks.filter((t) => !t.assignedTo).length;
  const totalCompleted = dayTasks.filter((t) => t.status === 'completed').length;

  const handleMonthSelect = (nextMonthFolder: string) => {
    const nextMeta = parseMonthSegment(nextMonthFolder) ?? MONTHS[0];
    const currentDayNum = Number(activeDayFolder.match(/\d+/)?.[0] ?? 1);
    const nextInfo = getMonthInfo(nextMeta.num, activeYear);
    const clampedDay = Math.min(currentDayNum, nextInfo.days);
    onChangeActiveDate(
      activeYear,
      nextMonthFolder,
      formatDayFolderName(clampedDay, nextInfo.short)
    );
  };

  return (
    <div className="space-y-6">
      {/* Day Folder Selector & Distribution Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-medium text-slate-500 whitespace-nowrap">
            {rootFolderName} /
          </span>
          <select
            aria-label="Select year"
            value={activeYear}
            onChange={(e) =>
              onChangeActiveDate(e.target.value, activeMonthFolder, activeDayFolder)
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <span className="text-slate-300">/</span>
          <select
            aria-label="Select month folder"
            value={activeMonthFolder}
            onChange={(e) => handleMonthSelect(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {MONTHS.map((m) => (
              <option key={m.folder} value={m.folder}>
                {m.folder}
              </option>
            ))}
          </select>
          <span className="text-slate-300">/</span>
          <select
            aria-label="Select day folder"
            value={activeDayFolder}
            onChange={(e) =>
              onChangeActiveDate(activeYear, activeMonthFolder, e.target.value)
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {dayOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="ml-1 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span aria-hidden="true">·</span>
            <span>{dayTasks.length} tickets</span>
            <span aria-hidden="true">·</span>
            <span>
              {totalDayHours}h work / {totalTeamCapacity}h capacity
            </span>
            <span aria-hidden="true">·</span>
            <span>{totalCompleted} done</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {totalUnassigned > 0 && (
            <button
              type="button"
              onClick={onDistributeUnassigned}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Distribute Unassigned ({totalUnassigned})</span>
            </button>
          )}
          {dayTasks.length > 0 && (
            <button
              type="button"
              onClick={onRebalanceAllPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-slate-500" />
              <span>Rebalance Pending</span>
            </button>
          )}
        </div>
      </div>

      {lastActionNotice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900"
        >
          <span>{lastActionNotice}</span>
        </div>
      )}

      {/* 5-Designer Daily Capacity & Availability Strip */}
      <section aria-label="Team Daily Availability">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Team Availability & Load Balance
            </h2>
            <p className="text-xs text-slate-500">
              Switching a designer to Half Day or Leave automatically reassigns their pending tickets.
            </p>
          </div>
          {dayTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTierFilter('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    tierFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Hours
                </button>
                {HOUR_TIERS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setTierFilter(h)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                      tierFilter === h
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by task status"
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
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${laneGridColsClass}`}>
          {designerLoads.map((slot) => {
            const { designer, availability, capacityHours, assignedHours, taskCount, overCapacityHours } =
              slot;
            const pct =
              capacityHours > 0
                ? Math.min(100, Math.round((assignedHours / capacityHours) * 100))
                : assignedHours > 0
                ? 100
                : 0;
            const barColor =
              availability.type === 'leave'
                ? 'bg-slate-300'
                : overCapacityHours > 0
                ? 'bg-red-600'
                : pct >= 85
                ? 'bg-amber-500'
                : 'bg-emerald-600';

            return (
              <div
                key={designer.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-slate-900">
                        {designer.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">{designer.role}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                      {assignedHours}h / {capacityHours}h
                    </span>
                  </div>

                  {/* Segmented Availability Switch */}
                  <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                    {(['full', 'half', 'leave'] as const).map((mode) => {
                      const active = availability.type === mode;
                      const label = mode === 'full' ? 'Full' : mode === 'half' ? 'Half' : 'Leave';
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onSetAvailability(designer.id, mode)}
                          className={`rounded-md py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? mode === 'leave'
                                ? 'bg-red-600 text-white shadow-sm'
                                : mode === 'half'
                                ? 'bg-amber-600 text-white shadow-sm'
                                : 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-transform duration-200 ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>
                      {taskCount} task{taskCount === 1 ? '' : 's'}
                    </span>
                    <span className={overCapacityHours > 0 ? 'font-medium text-red-600' : ''}>
                      {availability.type === 'leave'
                        ? 'On Leave'
                        : overCapacityHours > 0
                        ? `+${overCapacityHours}h over`
                        : `${Math.max(0, capacityHours - assignedHours)}h free`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Empty State for Day */}
      {dayTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <FolderPlus className="h-9 w-9 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
            No tickets indexed for {activeDayFolder} ({activeYear})
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            Import your <span className="font-mono text-slate-700">{rootFolderName}</span> folder or drop today&apos;s logo files into{' '}
            <span className="font-mono text-slate-700">1 Hour</span>–<span className="font-mono text-slate-700">5 Hour</span> buckets to distribute work across your {activeDesigners.length} active designer{activeDesigners.length === 1 ? '' : 's'}.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import Folder or Tickets</span>
            </button>
            <button
              type="button"
              onClick={onLoadSampleDay}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Load Sample Day (10 Logos)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Unassigned Queue */}
          {unassignedTasks.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Unassigned Queue ({unassignedTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={onDistributeUnassigned}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 transition-colors whitespace-nowrap"
                >
                  Auto-assign all
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {unassignedTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    thumbnail={thumbnails[task.id]}
                    designers={designers}
                    onReassign={onReassignTask}
                    onUpdateStatus={onUpdateTaskStatus}
                    onOpenNeki={onOpenNekiModal}
                    onSelect={onSelectTask}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Active Designer Work Lanes */}
          <div className={`grid grid-cols-1 gap-4 ${laneGridColsClass}`}>
            {designerLoads.map((slot) => {
              const laneTasks = filteredDayTasks.filter(
                (t) => t.assignedTo === slot.designer.id
              );
              const pendingInLane = laneTasks.filter(
                (t) => t.status !== 'completed'
              ).length;
              const needsManualCover =
                (slot.availability.type === 'leave' ||
                  slot.availability.type === 'half') &&
                pendingInLane > 0;

              return (
                <section
                  key={slot.designer.id}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-3">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-semibold text-slate-900">
                        {slot.designer.name}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {slot.completedHours}h done · {slot.pendingHours}h remaining
                      </p>
                      {needsManualCover && (
                        <p className="mt-0.5 text-[11px] font-medium text-amber-700">
                          {slot.availability.type === 'leave' ? 'On Leave' : 'Half Day'} · use Neki to reassign
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {laneTasks.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5 p-3">
                    {laneTasks.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
                        {slot.availability.type === 'leave'
                          ? 'On Leave'
                          : 'No assigned tickets'}
                      </div>
                    ) : (
                      laneTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          thumbnail={thumbnails[task.id]}
                          designers={designers}
                          onReassign={onReassignTask}
                          onUpdateStatus={onUpdateTaskStatus}
                          onOpenNeki={onOpenNekiModal}
                          onSelect={onSelectTask}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface TaskCardProps {
  task: AssetTask;
  thumbnail?: string;
  designers: Designer[];
  onReassign: (taskId: string, designerId: string | null) => void;
  onUpdateStatus: (taskId: string, status: TaskStatus) => void;
  onOpenNeki: (task: AssetTask) => void;
  onSelect: (task: AssetTask) => void;
}

function TaskCard({
  task,
  thumbnail,
  designers,
  onReassign,
  onUpdateStatus,
  onOpenNeki,
  onSelect,
}: TaskCardProps) {
  const isDone = task.status === 'completed';
  const isInProgress = task.status === 'in_progress';
  const nekiOriginName = task.nekiFromDesignerId
    ? designers.find((d) => d.id === task.nekiFromDesignerId)?.name
    : null;

  return (
    <article className="group rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 hover:border-slate-300 hover:bg-white transition-colors">
      <button
        type="button"
        onClick={() => onSelect(task)}
        className="block w-full text-left focus:outline-none"
      >
        <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
          {thumbnail ? (
            <img
              src={thumbnail}
              alt={task.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain p-1.5"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400">
              <FileText className="h-6 w-6" />
              <span className="mt-1 font-mono text-[11px] font-semibold uppercase text-slate-500">
                {task.format}
              </span>
            </div>
          )}
        </div>

        <p className="mt-2 truncate text-xs font-semibold text-slate-900" title={task.fileName}>
          {task.title}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 tabular-nums">
          {task.hourTier} Hour · {task.format.toUpperCase()} · {formatBytes(task.fileSize)}
        </p>
        {task.isNeki && nekiOriginName && (
          <p className="mt-0.5 truncate text-[11px] font-medium text-blue-700">
            Neki for {nekiOriginName}
          </p>
        )}
      </button>

      <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-slate-200/80 pt-2">
        <button
          type="button"
          onClick={() => onUpdateStatus(task.id, NEXT_STATUS[task.status])}
          className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
            isDone
              ? 'text-emerald-700 hover:bg-emerald-50'
              : isInProgress
              ? 'text-blue-700 hover:bg-blue-50'
              : 'text-amber-700 hover:bg-amber-50'
          }`}
          title="Click to advance status"
        >
          {isDone ? (
            <CheckCircle2 className="h-3 w-3 shrink-0" />
          ) : (
            <Clock className="h-3 w-3 shrink-0" />
          )}
          <span>{STATUS_LABEL[task.status]}</span>
        </button>

        <div className="flex items-center gap-1">
          {task.assignedTo && !isDone && (
            <button
              type="button"
              onClick={() => onOpenNeki(task)}
              className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap"
              title="Mark as Neki and assign to another designer"
            >
              Neki
            </button>
          )}
          <select
            aria-label={`Assign ${task.title}`}
            value={task.assignedTo ?? ''}
            onChange={(e) => onReassign(task.id, e.target.value || null)}
            className="max-w-[82px] truncate rounded border border-slate-200 bg-white px-1 py-1 text-[11px] text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">Unassigned</option>
            {designers
              .filter((d) => !d.isArchived || d.id === task.assignedTo)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </div>
      </div>
    </article>
  );
}
