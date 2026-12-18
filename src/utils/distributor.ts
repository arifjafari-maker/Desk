import {
  AssetTask,
  AvailabilitySchedule,
  DayAvailabilityEntry,
  Designer,
  RebalanceSummary,
} from '../types/studio';

export function getDesignerDayAvailability(
  designer: Designer,
  schedule: AvailabilitySchedule,
  dayKey: string
): DayAvailabilityEntry {
  return schedule[dayKey]?.[designer.id] ?? { type: 'full' };
}

export function getEffectiveCapacityHours(
  designer: Designer,
  entry: DayAvailabilityEntry
): number {
  switch (entry.type) {
    case 'leave':
      return 0;
    case 'half':
      return Math.max(0, Number((designer.dailyCapacityHours / 2).toFixed(1)));
    case 'custom':
      return Math.max(0, entry.customHours ?? designer.dailyCapacityHours);
    case 'full':
    default:
      return Math.max(0, designer.dailyCapacityHours);
  }
}

export interface DesignerDayLoad {
  designer: Designer;
  availability: DayAvailabilityEntry;
  capacityHours: number;
  assignedHours: number;
  completedHours: number;
  pendingHours: number;
  taskCount: number;
  utilizationRatio: number;
  overCapacityHours: number;
}

export function computeDesignerLoadsForDay(
  tasks: AssetTask[],
  designers: Designer[],
  schedule: AvailabilitySchedule,
  dayKey: string
): DesignerDayLoad[] {
  const dayTasks = tasks.filter((t) => t.dayKey === dayKey && t.assignedTo);
  const activeDesigners = designers.filter((d) => !d.isArchived);

  return activeDesigners.map((designer) => {
    const availability = getDesignerDayAvailability(designer, schedule, dayKey);
    const capacityHours = getEffectiveCapacityHours(designer, availability);
    const mine = dayTasks.filter((t) => t.assignedTo === designer.id);

    const assignedHours = mine.reduce((sum, t) => sum + t.hourTier, 0);
    const completedHours = mine
      .filter((t) => t.status === 'completed')
      .reduce((sum, t) => sum + t.hourTier, 0);
    const pendingHours = mine
      .filter((t) => t.status !== 'completed')
      .reduce((sum, t) => sum + t.hourTier, 0);

    const utilizationRatio =
      capacityHours > 0 ? assignedHours / capacityHours : assignedHours > 0 ? 999 : 0;

    return {
      designer,
      availability,
      capacityHours,
      assignedHours,
      completedHours,
      pendingHours,
      taskCount: mine.length,
      utilizationRatio,
      overCapacityHours: Math.max(0, assignedHours - capacityHours),
    };
  });
}

function pickBestDesignerId(
  loads: Map<string, { capacity: number; hours: number; count: number }>,
  excludeIds?: Set<string>
): string | null {
  let bestId: string | null = null;
  let bestScore = Infinity;
  let bestHours = Infinity;
  let bestCount = Infinity;

  for (const [id, stat] of loads.entries()) {
    if (stat.capacity <= 0) continue;
    if (excludeIds && excludeIds.has(id)) continue;

    const ratio = stat.hours / stat.capacity;
    if (
      ratio < bestScore - 1e-6 ||
      (Math.abs(ratio - bestScore) <= 1e-6 &&
        (stat.hours < bestHours || (stat.hours === bestHours && stat.count < bestCount)))
    ) {
      bestId = id;
      bestScore = ratio;
      bestHours = stat.hours;
      bestCount = stat.count;
    }
  }

  return bestId;
}

/**
 * Distributes unassigned tasks for a given day across available designers
 * using a Longest-Processing-Time-First load-balancing heuristic.
 */
export function distributeUnassignedForDay(
  allTasks: AssetTask[],
  designers: Designer[],
  schedule: AvailabilitySchedule,
  dayKey: string
): { tasks: AssetTask[]; summary: RebalanceSummary } {
  const activeDesigners = designers.filter((d) => !d.isArchived);
  const loads = new Map<string, { capacity: number; hours: number; count: number }>();

  for (const d of activeDesigners) {
    const cap = getEffectiveCapacityHours(d, getDesignerDayAvailability(d, schedule, dayKey));
    const existing = allTasks.filter((t) => t.dayKey === dayKey && t.assignedTo === d.id);
    loads.set(d.id, {
      capacity: cap,
      hours: existing.reduce((s, t) => s + t.hourTier, 0),
      count: existing.length,
    });
  }

  const unassignedIds = allTasks
    .filter((t) => t.dayKey === dayKey && !t.assignedTo)
    .sort((a, b) => b.hourTier - a.hourTier || a.fileName.localeCompare(b.fileName))
    .map((t) => t.id);

  if (unassignedIds.length === 0) {
    return {
      tasks: allTasks,
      summary: {
        reassignedCount: 0,
        unassignableCount: 0,
        affectedDesigners: [],
        message: 'No unassigned tasks in this day folder.',
      },
    };
  }

  const assignments = new Map<string, string>();
  const affected = new Set<string>();
  let unassignableCount = 0;

  for (const taskId of unassignedIds) {
    const task = allTasks.find((t) => t.id === taskId);
    if (!task) continue;
    const targetId = pickBestDesignerId(loads);
    if (!targetId) {
      unassignableCount++;
      continue;
    }
    assignments.set(taskId, targetId);
    affected.add(targetId);
    const stat = loads.get(targetId)!;
    stat.hours += task.hourTier;
    stat.count += 1;
  }

  const now = new Date().toISOString();
  const nextTasks = allTasks.map((t) => {
    const target = assignments.get(t.id);
    if (!target) return t;
    return {
      ...t,
      assignedTo: target,
      status: 'pending' as const,
      assignedAt: now,
    };
  });

  const assignedCount = assignments.size;
  return {
    tasks: nextTasks,
    summary: {
      reassignedCount: assignedCount,
      unassignableCount,
      affectedDesigners: Array.from(affected),
      message:
        unassignableCount > 0
          ? `Assigned ${assignedCount} tasks; ${unassignableCount} remained unassigned because no designers are available.`
          : `Distributed ${assignedCount} task${assignedCount === 1 ? '' : 's'} evenly across available designers.`,
    },
  };
}

/**
 * Automatically reassigns pending tasks when a designer's availability changes
 * (e.g. On Leave or switched to Half Day). Completed & in-progress work stays intact.
 */
export function rebalanceOnAvailabilityChange(
  allTasks: AssetTask[],
  designers: Designer[],
  schedule: AvailabilitySchedule,
  dayKey: string,
  changedDesignerId: string
): { tasks: AssetTask[]; summary: RebalanceSummary } {
  const changedDesigner = designers.find((d) => d.id === changedDesignerId);
  if (!changedDesigner) {
    return {
      tasks: allTasks,
      summary: {
        reassignedCount: 0,
        unassignableCount: 0,
        affectedDesigners: [],
        message: 'Designer not found.',
      },
    };
  }

  const newEntry = getDesignerDayAvailability(changedDesigner, schedule, dayKey);
  const newCap = getEffectiveCapacityHours(changedDesigner, newEntry);

  const designerDayTasks = allTasks.filter(
    (t) => t.dayKey === dayKey && t.assignedTo === changedDesignerId
  );

  // Tasks that cannot be automatically pulled away: completed + in_progress
  const lockedHours = designerDayTasks
    .filter((t) => t.status === 'completed' || t.status === 'in_progress')
    .reduce((s, t) => s + t.hourTier, 0);

  const pendingTasks = designerDayTasks
    .filter((t) => t.status === 'pending')
    .sort((a, b) => b.hourTier - a.hourTier);

  const tasksToReassign: AssetTask[] = [];

  if (newCap === 0) {
    // On Leave: reassign ALL pending tasks
    tasksToReassign.push(...pendingTasks);
  } else {
    // Half day or custom reduction: keep what fits within newCap, move excess pending
    let runningHours = lockedHours;
    for (const task of pendingTasks) {
      if (runningHours + task.hourTier <= newCap) {
        runningHours += task.hourTier;
      } else {
        tasksToReassign.push(task);
      }
    }
  }

  if (tasksToReassign.length === 0) {
    return {
      tasks: allTasks,
      summary: {
        reassignedCount: 0,
        unassignableCount: 0,
        affectedDesigners: [],
        message: `${changedDesigner.name}'s pending workload fits within ${newCap}h capacity.`,
      },
    };
  }

  // Build loads excluding tasksToReassign
  const reassignIds = new Set(tasksToReassign.map((t) => t.id));
  const loads = new Map<string, { capacity: number; hours: number; count: number }>();

  for (const d of designers) {
    const cap = getEffectiveCapacityHours(d, getDesignerDayAvailability(d, schedule, dayKey));
    const remaining = allTasks.filter(
      (t) => t.dayKey === dayKey && t.assignedTo === d.id && !reassignIds.has(t.id)
    );
    loads.set(d.id, {
      capacity: cap,
      hours: remaining.reduce((s, t) => s + t.hourTier, 0),
      count: remaining.length,
    });
  }

  const excludeSet = new Set<string>([changedDesignerId]);
  const newAssignments = new Map<string, string | null>();
  const affected = new Set<string>();
  let reassignedCount = 0;
  let unassignableCount = 0;

  for (const task of tasksToReassign) {
    const targetId = pickBestDesignerId(loads, excludeSet);
    if (!targetId) {
      newAssignments.set(task.id, null);
      unassignableCount++;
      continue;
    }
    newAssignments.set(task.id, targetId);
    affected.add(targetId);
    reassignedCount++;
    const stat = loads.get(targetId)!;
    stat.hours += task.hourTier;
    stat.count += 1;
  }

  const now = new Date().toISOString();
  const nextTasks = allTasks.map((t) => {
    if (!newAssignments.has(t.id)) return t;
    const target = newAssignments.get(t.id) ?? null;
    return {
      ...t,
      assignedTo: target,
      status: target ? ('pending' as const) : ('unassigned' as const),
      assignedAt: target ? now : null,
    };
  });

  return {
    tasks: nextTasks,
    summary: {
      reassignedCount,
      unassignableCount,
      affectedDesigners: Array.from(affected),
      message:
        unassignableCount > 0
          ? `Moved ${reassignedCount} pending task${reassignedCount === 1 ? '' : 's'} from ${changedDesigner.name}; ${unassignableCount} returned to unassigned queue.`
          : `Automatically reassigned ${reassignedCount} pending task${reassignedCount === 1 ? '' : 's'} from ${changedDesigner.name} to available teammates.`,
    },
  };
}

/**
 * Full rebalance of all unassigned + pending tasks for a day across available designers.
 */
export function rebalanceAllPendingForDay(
  allTasks: AssetTask[],
  designers: Designer[],
  schedule: AvailabilitySchedule,
  dayKey: string
): { tasks: AssetTask[]; summary: RebalanceSummary } {
  const activeDesigners = designers.filter((d) => !d.isArchived);
  const lockedHoursByDesigner = new Map<string, number>();
  const lockedCountByDesigner = new Map<string, number>();

  for (const d of activeDesigners) {
    const locked = allTasks.filter(
      (t) =>
        t.dayKey === dayKey &&
        t.assignedTo === d.id &&
        (t.status === 'completed' || t.status === 'in_progress')
    );
    lockedHoursByDesigner.set(
      d.id,
      locked.reduce((s, t) => s + t.hourTier, 0)
    );
    lockedCountByDesigner.set(d.id, locked.length);
  }

  const loads = new Map<string, { capacity: number; hours: number; count: number }>();
  for (const d of activeDesigners) {
    const cap = getEffectiveCapacityHours(d, getDesignerDayAvailability(d, schedule, dayKey));
    loads.set(d.id, {
      capacity: cap,
      hours: lockedHoursByDesigner.get(d.id) ?? 0,
      count: lockedCountByDesigner.get(d.id) ?? 0,
    });
  }

  const movable = allTasks
    .filter(
      (t) => t.dayKey === dayKey && (t.status === 'pending' || t.status === 'unassigned')
    )
    .sort((a, b) => b.hourTier - a.hourTier || a.fileName.localeCompare(b.fileName));

  if (movable.length === 0) {
    return {
      tasks: allTasks,
      summary: {
        reassignedCount: 0,
        unassignableCount: 0,
        affectedDesigners: [],
        message: 'No pending or unassigned tasks to rebalance.',
      },
    };
  }

  const assignments = new Map<string, string | null>();
  const affected = new Set<string>();
  let reassignedCount = 0;
  let unassignableCount = 0;

  for (const task of movable) {
    const targetId = pickBestDesignerId(loads);
    if (!targetId) {
      assignments.set(task.id, null);
      unassignableCount++;
      continue;
    }
    assignments.set(task.id, targetId);
    affected.add(targetId);
    reassignedCount++;
    const stat = loads.get(targetId)!;
    stat.hours += task.hourTier;
    stat.count += 1;
  }

  const now = new Date().toISOString();
  const nextTasks = allTasks.map((t) => {
    if (!assignments.has(t.id)) return t;
    const target = assignments.get(t.id) ?? null;
    return {
      ...t,
      assignedTo: target,
      status: target ? ('pending' as const) : ('unassigned' as const),
      assignedAt: target ? now : null,
    };
  });

  return {
    tasks: nextTasks,
    summary: {
      reassignedCount,
      unassignableCount,
      affectedDesigners: Array.from(affected),
      message:
        unassignableCount > 0
          ? `Rebalanced ${reassignedCount} tasks; ${unassignableCount} could not be assigned (no available capacity).`
          : `Rebalanced ${reassignedCount} pending/unassigned tasks across available designers.`,
    },
  };
}
