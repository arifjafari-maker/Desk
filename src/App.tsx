import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Upload } from 'lucide-react';
import {
  ActiveView,
  AssetTask,
  AvailabilitySchedule,
  AvailabilityType,
  Designer,
  HourTier,
  NekiReason,
  NekiTransfer,
  StudioSettings,
  TaskStatus,
} from './types/studio';
import { makeDayKey } from './utils/pathParser';
import {
  computeDesignerLoadsForDay,
  distributeUnassignedForDay,
  rebalanceAllPendingForDay,
} from './utils/distributor';
import {
  StudioBackupPayload,
  clearAllStudioData,
  deleteMediaRecord,
  downloadJsonBackup,
  downloadTasksCsv,
  getThumbnailMap,
  loadAllTasks,
  loadAvailability,
  loadDesigners,
  loadSettings,
  saveAllTasks,
  saveAvailability,
  saveDesigners,
  saveMediaThumbnailsBatch,
  saveSettings,
} from './utils/storage';
import { IngestFileEntry, ingestFilesIntoStudio } from './utils/fileProcessor';
import { generateSampleDayTasks } from './utils/sampleData';
import { Sidebar } from './components/Sidebar';
import { DistributionBoard } from './components/DistributionBoard';
import { TeamCapacityView } from './components/TeamCapacityView';
import { FolderExplorerView } from './components/FolderExplorerView';
import { AssetArchiveView } from './components/AssetArchiveView';
import { ImportModal } from './components/ImportModal';
import { AssetPreviewModal } from './components/AssetPreviewModal';
import { ExportBackupModal, ExportBackupOptions } from './components/ExportBackupModal';
import { NekiHistoryView } from './components/NekiHistoryView';
import { NekiAssignModal } from './components/NekiAssignModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const VIEW_TITLE: Record<ActiveView, string> = {
  distribution: 'Daily Distribution',
  team: 'Team & Capacity',
  neki: 'Neki History',
  folders: 'Folder Structure',
  archive: 'Asset Archive',
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('distribution');
  const [designers, setDesigners] = useState<Designer[]>(() => loadDesigners());
  const [schedule, setSchedule] = useState<AvailabilitySchedule>(() => loadAvailability());
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [tasks, setTasks] = useState<AssetTask[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<AssetTask | null>(null);
  const [nekiTaskTarget, setNekiTaskTarget] = useState<AssetTask | null>(null);
  const [lastActionNotice, setLastActionNotice] = useState<string | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Initial load of indexed tasks + thumbnails from IndexedDB / localStorage
  useEffect(() => {
    let active = true;
    (async () => {
      const loadedTasks = await loadAllTasks();
      const thumbMap = await getThumbnailMap(loadedTasks.map((t) => t.id));
      if (!active) return;
      setTasks(loadedTasks);
      setThumbnails(thumbMap);
      setIsLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistTasks = useCallback((nextTasks: AssetTask[]) => {
    setTasks(nextTasks);
    void saveAllTasks(nextTasks);
  }, []);

  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const activeDayKey = makeDayKey(
    settings.activeYear,
    settings.activeMonthFolder,
    settings.activeDayFolder
  );

  const handleChangeActiveDate = (
    year: string,
    monthFolder: string,
    dayFolder: string
  ) => {
    updateSettings({
      activeYear: year,
      activeMonthFolder: monthFolder,
      activeDayFolder: dayFolder,
    });
    setLastActionNotice(null);
  };

  const handleSetAvailability = (
    designerId: string,
    type: AvailabilityType,
    customHours?: number
  ) => {
    const nextSchedule: AvailabilitySchedule = {
      ...schedule,
      [activeDayKey]: {
        ...(schedule[activeDayKey] ?? {}),
        [designerId]: {
          type,
          ...(customHours !== undefined ? { customHours } : {}),
        },
      },
    };
    setSchedule(nextSchedule);
    saveAvailability(nextSchedule);

    const designerName =
      designers.find((d) => d.id === designerId)?.name ?? 'Designer';
    const pendingMine = tasks.filter(
      (t) =>
        t.dayKey === activeDayKey &&
        t.assignedTo === designerId &&
        t.status !== 'completed'
    ).length;

    if (type === 'leave' || type === 'half') {
      const label = type === 'leave' ? 'On Leave' : 'Half Day';
      setLastActionNotice(
        pendingMine > 0
          ? `${designerName} marked ${label}. ${pendingMine} open ticket${
              pendingMine === 1 ? '' : 's'
            } kept in their lane so you can manually mark and assign Neki.`
          : `${designerName} marked ${label}.`
      );
    } else {
      setLastActionNotice(`${designerName} set to Full Day.`);
    }
  };

  const handleDistributeUnassigned = () => {
    const { tasks: nextTasks, summary } = distributeUnassignedForDay(
      tasks,
      designers,
      schedule,
      activeDayKey
    );
    persistTasks(nextTasks);
    setLastActionNotice(summary.message);
  };

  const handleRebalanceAllPending = () => {
    const { tasks: nextTasks, summary } = rebalanceAllPendingForDay(
      tasks,
      designers,
      schedule,
      activeDayKey
    );
    persistTasks(nextTasks);
    setLastActionNotice(summary.message);
  };

  const handleReassignTask = (taskId: string, designerId: string | null) => {
    const now = new Date().toISOString();
    const nextTasks = tasks.map((t) => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        assignedTo: designerId,
        status: designerId
          ? t.status === 'unassigned'
            ? ('pending' as const)
            : t.status
          : ('unassigned' as const),
        assignedAt: designerId ? now : null,
      };
    });
    persistTasks(nextTasks);
  };

  const handleConfirmNeki = (
    taskId: string,
    toDesignerId: string,
    reason: NekiReason,
    note: string
  ) => {
    const now = new Date().toISOString();
    let noticeMsg = '';

    const nextTasks = tasks.map((t) => {
      if (t.id !== taskId) return t;
      const fromDesignerId = t.assignedTo ?? '';
      const fromName =
        designers.find((d) => d.id === fromDesignerId)?.name ?? 'Unassigned';
      const toName =
        designers.find((d) => d.id === toDesignerId)?.name ?? 'Designer';

      const newTransfer: NekiTransfer = {
        id: `neki-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromDesignerId,
        toDesignerId,
        reason,
        ...(note ? { note } : {}),
        transferredAt: now,
        completedAt: null,
      };

      noticeMsg = `Marked "${t.title}" as Neki for ${fromName} and assigned to ${toName}.`;

      return {
        ...t,
        assignedTo: toDesignerId,
        status: t.status === 'unassigned' ? ('pending' as const) : t.status,
        assignedAt: now,
        isNeki: true,
        nekiFromDesignerId: fromDesignerId || t.nekiFromDesignerId || null,
        nekiHistory: [...(t.nekiHistory ?? []), newTransfer],
      };
    });

    persistTasks(nextTasks);
    if (noticeMsg) setLastActionNotice(noticeMsg);
  };

  const handleUpdateTaskStatus = (taskId: string, status: TaskStatus) => {
    const now = new Date().toISOString();
    const nextTasks = tasks.map((t) => {
      if (t.id !== taskId) return t;
      const completedAt = status === 'completed' ? now : null;
      const updatedHistory =
        t.nekiHistory && t.nekiHistory.length > 0
          ? t.nekiHistory.map((entry, idx) =>
              idx === t.nekiHistory!.length - 1
                ? { ...entry, completedAt }
                : entry
            )
          : t.nekiHistory;

      return {
        ...t,
        status,
        completedAt,
        ...(updatedHistory ? { nekiHistory: updatedHistory } : {}),
      };
    });
    persistTasks(nextTasks);
  };

  const handleSaveTaskDetail = (taskId: string, patch: Partial<AssetTask>) => {
    const nextTasks = tasks.map((t) => {
      if (t.id !== taskId) return t;
      const updated = { ...t, ...patch };
      if (
        patch.status !== undefined &&
        updated.nekiHistory &&
        updated.nekiHistory.length > 0
      ) {
        const lastIdx = updated.nekiHistory.length - 1;
        updated.nekiHistory = updated.nekiHistory.map((entry, idx) =>
          idx === lastIdx
            ? {
                ...entry,
                completedAt:
                  patch.status === 'completed' ? updated.completedAt : null,
              }
            : entry
        );
      }
      return updated;
    });
    persistTasks(nextTasks);
  };

  const handleDeleteTask = (taskId: string) => {
    const nextTasks = tasks.filter((t) => t.id !== taskId);
    persistTasks(nextTasks);
    void deleteMediaRecord(taskId);
    setThumbnails((prev) => {
      const copy = { ...prev };
      delete copy[taskId];
      return copy;
    });
  };

  const handleUpdateDesigner = (id: string, patch: Partial<Designer>) => {
    setDesigners((prev) => {
      const next = prev.map((d) => (d.id === id ? { ...d, ...patch } : d));
      saveDesigners(next);
      return next;
    });
  };

  const handleAddDesigner = (
    name: string,
    role: string,
    dailyCapacityHours: number
  ) => {
    const palette = [
      '#2563EB',
      '#0D9488',
      '#7C3AED',
      '#D97706',
      '#DC2626',
      '#0284C7',
      '#059669',
      '#4F46E5',
    ];
    const initials = name
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const newDesigner: Designer = {
      id: `des-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      role,
      dailyCapacityHours,
      accentColor: palette[designers.length % palette.length],
      initials: initials || 'DS',
      isArchived: false,
    };

    const next = [...designers, newDesigner];
    setDesigners(next);
    saveDesigners(next);
    setLastActionNotice(`Added ${name} (${dailyCapacityHours}h/day) to the active team.`);
  };

  const handleRemoveDesigner = (id: string) => {
    const activeCount = designers.filter((d) => !d.isArchived).length;
    if (activeCount <= 1) {
      setLastActionNotice('At least 1 active designer must remain on the team.');
      return;
    }

    const target = designers.find((d) => d.id === id);
    if (!target) return;

    // Move any open (non-completed) tickets assigned to this designer back to Unassigned
    let movedCount = 0;
    const nextTasks = tasks.map((t) => {
      if (t.assignedTo === id && t.status !== 'completed') {
        movedCount++;
        return {
          ...t,
          assignedTo: null,
          status: 'unassigned' as const,
          assignedAt: null,
        };
      }
      return t;
    });
    if (movedCount > 0) {
      persistTasks(nextTasks);
    }

    // Preserve designer record as archived if they have completed tasks or Neki history
    const hasHistory = tasks.some(
      (t) =>
        (t.assignedTo === id && t.status === 'completed') ||
        t.nekiFromDesignerId === id ||
        (t.nekiHistory ?? []).some(
          (n) => n.fromDesignerId === id || n.toDesignerId === id
        )
    );

    const nextDesigners = hasHistory
      ? designers.map((d) => (d.id === id ? { ...d, isArchived: true } : d))
      : designers.filter((d) => d.id !== id);

    setDesigners(nextDesigners);
    saveDesigners(nextDesigners);
    setLastActionNotice(
      movedCount > 0
        ? `Removed ${target.name} from the active team and returned ${movedCount} open ticket${
            movedCount === 1 ? '' : 's'
          } to Unassigned.`
        : `Removed ${target.name} from the active team.`
    );
  };

  const handleRestoreDesigner = (id: string) => {
    const target = designers.find((d) => d.id === id);
    const next = designers.map((d) =>
      d.id === id ? { ...d, isArchived: false } : d
    );
    setDesigners(next);
    saveDesigners(next);
    if (target) {
      setLastActionNotice(`Restored ${target.name} to the active team.`);
    }
  };

  const handleIngest = async (
    entries: IngestFileEntry[],
    context: {
      year: string;
      monthFolder: string;
      dayFolder: string;
      hourTier: HourTier;
      autoDistribute: boolean;
    }
  ) => {
    const existingPaths = new Set(tasks.map((t) => t.relativePath.toLowerCase()));
    const result = await ingestFilesIntoStudio(
      entries,
      {
        rootFolderName: settings.rootFolderName,
        year: context.year,
        monthFolder: context.monthFolder,
        dayFolder: context.dayFolder,
        hourTier: context.hourTier,
      },
      existingPaths
    );

    if (result.newTasks.length === 0) {
      setLastActionNotice(
        result.duplicateCount > 0
          ? `Skipped ${result.duplicateCount} already-indexed file(s).`
          : `No supported image or PDF files found (.jpg, .jpeg, .png, .svg, .pdf).`
      );
      return;
    }

    setThumbnails((prev) => ({ ...prev, ...result.thumbnails }));

    // Switch focus to the imported day if all imported tasks share a day
    const firstImported = result.newTasks[0];
    const targetDayKey = firstImported.dayKey;
    updateSettings({
      activeYear: firstImported.year,
      activeMonthFolder: firstImported.monthFolder,
      activeDayFolder: firstImported.dayFolder,
    });

    let combined = [...tasks, ...result.newTasks];

    if (context.autoDistribute) {
      const dayKeys = Array.from(new Set(result.newTasks.map((t) => t.dayKey)));
      for (const dk of dayKeys) {
        const distributed = distributeUnassignedForDay(combined, designers, schedule, dk);
        combined = distributed.tasks;
      }
    }

    persistTasks(combined);
    setActiveView('distribution');

    const parts = [`Indexed ${result.newTasks.length} new ticket${result.newTasks.length === 1 ? '' : 's'}`];
    if (context.autoDistribute) parts.push('distributed across available designers');
    if (result.duplicateCount > 0) parts.push(`${result.duplicateCount} duplicate(s) skipped`);
    if (result.skippedCount > 0) parts.push(`${result.skippedCount} unsupported file(s) ignored`);
    if (targetDayKey !== activeDayKey) {
      parts.push(`opened ${firstImported.year} / ${firstImported.monthFolder} / ${firstImported.dayFolder}`);
    }
    setLastActionNotice(parts.join(' · ') + '.');
  };

  const handleLoadSampleDay = async () => {
    const { tasks: sampleTasks, thumbnails: sampleThumbs } = await generateSampleDayTasks(
      settings.rootFolderName,
      settings.activeYear,
      settings.activeMonthFolder,
      settings.activeDayFolder
    );
    setThumbnails((prev) => ({ ...prev, ...sampleThumbs }));
    const combined = [...tasks, ...sampleTasks];
    const { tasks: distributed, summary } = distributeUnassignedForDay(
      combined,
      designers,
      schedule,
      activeDayKey
    );
    persistTasks(distributed);
    setLastActionNotice(`Loaded 10 sample logo tickets for ${settings.activeDayFolder}. ${summary.message}`);
  };

  const handleConfirmExport = async (options: ExportBackupOptions) => {
    const exportTasks =
      options.scope === 'month'
        ? tasks.filter(
            (t) => t.year === options.year && t.monthFolder === options.monthFolder
          )
        : tasks;

    const exportAvailability: AvailabilitySchedule = {};
    if (options.scope === 'month') {
      const prefix = `${options.year}|${options.monthFolder}|`;
      for (const [dayKey, entry] of Object.entries(schedule)) {
        if (dayKey.startsWith(prefix)) {
          exportAvailability[dayKey] = entry;
        }
      }
    } else {
      Object.assign(exportAvailability, schedule);
    }

    let exportThumbnails: Record<string, string> | undefined;
    let thumbCount = 0;
    if (options.includeThumbnails) {
      const idbThumbs = await getThumbnailMap(exportTasks.map((t) => t.id));
      exportThumbnails = {};
      for (const t of exportTasks) {
        const dataUrl = idbThumbs[t.id] ?? thumbnails[t.id];
        if (dataUrl) {
          exportThumbnails[t.id] = dataUrl;
          thumbCount++;
        }
      }
    }

    const cleanMonthSlug = options.monthFolder
      .replace(/\.\s*/g, '-')
      .replace(/\s+/g, '-');
    const suggestedFileName =
      options.scope === 'month'
        ? `snapdesk-${options.year}-${cleanMonthSlug}.json`
        : `snapdesk-full-backup-${new Date().toISOString().slice(0, 10)}.json`;

    const result = await downloadJsonBackup(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        scope: options.scope,
        period:
          options.scope === 'month'
            ? { year: options.year, monthFolder: options.monthFolder }
            : undefined,
        includesThumbnails: options.includeThumbnails,
        settings,
        designers,
        availability: exportAvailability,
        tasks: exportTasks,
        ...(exportThumbnails ? { thumbnails: exportThumbnails } : {}),
      },
      suggestedFileName
    );

    if (result.status === 'cancelled') {
      return;
    }

    const thumbNote = options.includeThumbnails
      ? ` and ${thumbCount} thumbnail${thumbCount === 1 ? '' : 's'}`
      : '';

    if (result.status === 'saved') {
      setLastActionNotice(
        `Saved "${result.fileName}" (${exportTasks.length} tasks${thumbNote}) to your chosen folder.`
      );
      return;
    }

    setLastActionNotice(
      `Downloaded "${result.fileName}" (${exportTasks.length} tasks${thumbNote}). ${result.fallbackReason ?? ''}`.trim()
    );
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StudioBackupPayload;
      if (!parsed || !Array.isArray(parsed.tasks)) {
        setLastActionNotice('Invalid backup file format.');
        return;
      }

      const incomingThumbs =
        parsed.thumbnails && typeof parsed.thumbnails === 'object'
          ? parsed.thumbnails
          : {};
      const restoredThumbCount = Object.keys(incomingThumbs).length;
      if (restoredThumbCount > 0) {
        await saveMediaThumbnailsBatch(incomingThumbs);
        setThumbnails((prev) => ({ ...prev, ...incomingThumbs }));
      }

      if (parsed.scope === 'month' && parsed.period) {
        const { year, monthFolder } = parsed.period;
        // Replace/merge tasks for this specific month while preserving all other months
        const otherMonths = tasks.filter(
          (t) => !(t.year === year && t.monthFolder === monthFolder)
        );
        const mergedTasks = [...otherMonths, ...parsed.tasks];
        persistTasks(mergedTasks);

        if (parsed.availability) {
          const nextSchedule = { ...schedule, ...parsed.availability };
          setSchedule(nextSchedule);
          saveAvailability(nextSchedule);
        }

        if (tasks.length === 0 && Array.isArray(parsed.designers) && parsed.designers.length > 0) {
          setDesigners(parsed.designers);
          saveDesigners(parsed.designers);
        }

        const firstDay = parsed.tasks[0]?.dayFolder;
        updateSettings({
          activeYear: year,
          activeMonthFolder: monthFolder,
          ...(firstDay ? { activeDayFolder: firstDay } : {}),
        });

        setLastActionNotice(
          `Restored ${year} / ${monthFolder}: ${parsed.tasks.length} tasks and ${restoredThumbCount} thumbnails merged into your local index.`
        );
        return;
      }

      // Full studio backup restore
      if (Array.isArray(parsed.designers) && parsed.designers.length > 0) {
        setDesigners(parsed.designers);
        saveDesigners(parsed.designers);
      }
      if (parsed.availability) {
        setSchedule(parsed.availability);
        saveAvailability(parsed.availability);
      }
      if (parsed.settings) {
        setSettings(parsed.settings);
        saveSettings(parsed.settings);
      }
      persistTasks(parsed.tasks);
      setLastActionNotice(
        `Restored ${parsed.tasks.length} indexed assets and ${restoredThumbCount} thumbnails from JSON backup.`
      );
    } catch {
      setLastActionNotice(
        'Could not parse backup file. Ensure it is a valid SnapDesk JSON export.'
      );
    }
  };

  const handleConfirmClearAll = async () => {
    await clearAllStudioData();
    setTasks([]);
    setThumbnails({});
    setSchedule({});
    setConfirmClearOpen(false);
    setLastActionNotice('Cleared local asset index and daily availability schedule.');
  };

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        totalTasks={tasks.length}
        pendingCount={pendingCount}
        completedCount={completedCount}
        onExportBackup={() => setIsExportOpen(true)}
        onImportBackup={handleImportBackup}
        onClearAll={() => setConfirmClearOpen(true)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-semibold text-slate-900">
                {VIEW_TITLE[activeView]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Folder / Tickets</span>
          </button>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {activeView !== 'distribution' && lastActionNotice && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900"
            >
              {lastActionNotice}
            </div>
          )}
          {!isLoaded ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : activeView === 'distribution' ? (
            <DistributionBoard
              tasks={tasks}
              thumbnails={thumbnails}
              designers={designers}
              schedule={schedule}
              rootFolderName={settings.rootFolderName}
              activeYear={settings.activeYear}
              activeMonthFolder={settings.activeMonthFolder}
              activeDayFolder={settings.activeDayFolder}
              lastActionNotice={lastActionNotice}
              onChangeActiveDate={handleChangeActiveDate}
              onSetAvailability={(id, type) => handleSetAvailability(id, type)}
              onDistributeUnassigned={handleDistributeUnassigned}
              onRebalanceAllPending={handleRebalanceAllPending}
              onReassignTask={handleReassignTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onOpenNekiModal={setNekiTaskTarget}
              onOpenImport={() => setIsImportOpen(true)}
              onLoadSampleDay={handleLoadSampleDay}
              onSelectTask={setSelectedTask}
            />
          ) : activeView === 'team' ? (
            <TeamCapacityView
              designers={designers}
              tasks={tasks}
              schedule={schedule}
              activeYear={settings.activeYear}
              activeMonthFolder={settings.activeMonthFolder}
              activeDayFolder={settings.activeDayFolder}
              onUpdateDesigner={handleUpdateDesigner}
              onAddDesigner={handleAddDesigner}
              onRemoveDesigner={handleRemoveDesigner}
              onRestoreDesigner={handleRestoreDesigner}
              onSetAvailability={handleSetAvailability}
            />
          ) : activeView === 'neki' ? (
            <NekiHistoryView
              tasks={tasks}
              designers={designers}
              onSelectTask={setSelectedTask}
            />
          ) : activeView === 'folders' ? (
            <FolderExplorerView
              rootFolderName={settings.rootFolderName}
              tasks={tasks}
              thumbnails={thumbnails}
              designers={designers}
              activeYear={settings.activeYear}
              activeMonthFolder={settings.activeMonthFolder}
              activeDayFolder={settings.activeDayFolder}
              onJumpToDayBoard={(y, m, d) => {
                handleChangeActiveDate(y, m, d);
                setActiveView('distribution');
              }}
              onSelectTask={setSelectedTask}
              onOpenImport={() => setIsImportOpen(true)}
            />
          ) : (
            <AssetArchiveView
              tasks={tasks}
              thumbnails={thumbnails}
              designers={designers}
              onSelectTask={setSelectedTask}
              onExportCsv={(filtered) => downloadTasksCsv(filtered, designers)}
              onOpenImport={() => setIsImportOpen(true)}
            />
          )}
        </main>
      </div>

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        rootFolderName={settings.rootFolderName}
        defaultYear={settings.activeYear}
        defaultMonthFolder={settings.activeMonthFolder}
        defaultDayFolder={settings.activeDayFolder}
        onIngest={handleIngest}
      />

      <AssetPreviewModal
        task={selectedTask}
        thumbnail={selectedTask ? thumbnails[selectedTask.id] : undefined}
        designers={designers}
        onClose={() => setSelectedTask(null)}
        onSaveTask={handleSaveTaskDetail}
        onDeleteTask={handleDeleteTask}
      />

      <ExportBackupModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        tasks={tasks}
        thumbnails={thumbnails}
        defaultYear={settings.activeYear}
        defaultMonthFolder={settings.activeMonthFolder}
        onConfirmExport={handleConfirmExport}
      />

      <NekiAssignModal
        task={nekiTaskTarget}
        designers={designers}
        designerLoads={computeDesignerLoadsForDay(
          tasks,
          designers,
          schedule,
          nekiTaskTarget?.dayKey ?? activeDayKey
        )}
        onClose={() => setNekiTaskTarget(null)}
        onConfirmNeki={handleConfirmNeki}
      />

      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Clear Local Index?
            </h2>
            <p className="mt-2 text-xs text-slate-600">
              This removes all indexed tasks, cached previews, and daily availability overrides from this browser&apos;s local storage. Your original files on your PC are never touched.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Clear Local Index
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
