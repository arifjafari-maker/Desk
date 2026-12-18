import {
  AssetTask,
  AvailabilitySchedule,
  Designer,
  StudioSettings,
} from '../types/studio';
import { getCurrentDefaultDate } from './pathParser';

const LS_DESIGNERS = 'snapdesk_designers_v1';
const LS_AVAILABILITY = 'snapdesk_availability_v1';
const LS_SETTINGS = 'snapdesk_settings_v1';
const LS_TASKS = 'snapdesk_tasks_v1';

const IDB_NAME = 'snapdesk_offline_db';
const IDB_VERSION = 1;
const STORE_MEDIA = 'asset_media';
const STORE_TASKS = 'asset_tasks';

export interface MediaRecord {
  id: string;
  thumbnailDataUrl: string | null;
  blob: Blob | null;
  mimeType: string;
}

export const DEFAULT_DESIGNERS: Designer[] = [
  {
    id: 'des-1',
    name: 'Designer 1',
    role: 'Senior Brand Designer',
    dailyCapacityHours: 8,
    accentColor: '#2563EB',
    initials: 'D1',
  },
  {
    id: 'des-2',
    name: 'Designer 2',
    role: 'Logo & Vector Specialist',
    dailyCapacityHours: 8,
    accentColor: '#0D9488',
    initials: 'D2',
  },
  {
    id: 'des-3',
    name: 'Designer 3',
    role: 'Identity & Print Designer',
    dailyCapacityHours: 8,
    accentColor: '#7C3AED',
    initials: 'D3',
  },
  {
    id: 'des-4',
    name: 'Designer 4',
    role: 'Visual Production Artist',
    dailyCapacityHours: 8,
    accentColor: '#D97706',
    initials: 'D4',
  },
  {
    id: 'des-5',
    name: 'Designer 5',
    role: 'Vector & Packaging Artist',
    dailyCapacityHours: 8,
    accentColor: '#DC2626',
    initials: 'D5',
  },
];

export function getDefaultSettings(): StudioSettings {
  const current = getCurrentDefaultDate();
  return {
    rootFolderName: 'snap jpegs',
    defaultDailyHours: 8,
    activeYear: current.year,
    activeMonthFolder: current.monthFolder,
    activeDayFolder: current.dayFolder,
  };
}

export function loadDesigners(): Designer[] {
  try {
    const raw = localStorage.getItem(LS_DESIGNERS);
    if (!raw) return DEFAULT_DESIGNERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_DESIGNERS;
  } catch {
    return DEFAULT_DESIGNERS;
  }
}

export function saveDesigners(designers: Designer[]): void {
  try {
    localStorage.setItem(LS_DESIGNERS, JSON.stringify(designers));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAvailability(): AvailabilitySchedule {
  try {
    const raw = localStorage.getItem(LS_AVAILABILITY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAvailability(schedule: AvailabilitySchedule): void {
  try {
    localStorage.setItem(LS_AVAILABILITY, JSON.stringify(schedule));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (!raw) return getDefaultSettings();
    return { ...getDefaultSettings(), ...JSON.parse(raw) };
  } catch {
    return getDefaultSettings();
  }
}

export function saveSettings(settings: StudioSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TASKS)) {
        db.createObjectStore(STORE_TASKS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllTasks(): Promise<AssetTask[]> {
  try {
    const db = await openDB();
    const tasks = await new Promise<AssetTask[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TASKS, 'readonly');
      const store = tx.objectStore(STORE_TASKS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as AssetTask[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    if (tasks.length > 0) {
      return tasks;
    }
  } catch {
    // Fall back to localStorage if IndexedDB unavailable
  }

  try {
    const raw = localStorage.getItem(LS_TASKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveAllTasks(tasks: AssetTask[]): Promise<void> {
  try {
    localStorage.setItem(LS_TASKS, JSON.stringify(tasks));
  } catch {
    // IndexedDB handles large archives if localStorage cap is reached
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TASKS, 'readwrite');
      const store = tx.objectStore(STORE_TASKS);
      store.clear();
      for (const task of tasks) {
        store.put(task);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB failure if restricted
  }
}

export async function saveMediaRecord(record: MediaRecord): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB failure gracefully
  }
}

export async function getMediaRecord(id: string): Promise<MediaRecord | null> {
  try {
    const db = await openDB();
    return await new Promise<MediaRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(id);
      req.onsuccess = () => resolve((req.result as MediaRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getThumbnailMap(ids: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  if (ids.length === 0) return result;
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_MEDIA);
      let pending = ids.length;
      for (const id of ids) {
        const req = store.get(id);
        req.onsuccess = () => {
          const rec = req.result as MediaRecord | undefined;
          if (rec?.thumbnailDataUrl) {
            result[id] = rec.thumbnailDataUrl;
          }
          pending--;
          if (pending === 0) resolve();
        };
        req.onerror = () => {
          pending--;
          if (pending === 0) resolve();
        };
      }
    });
  } catch {
    // Ignore IDB failure
  }
  return result;
}

export async function deleteMediaRecord(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearAllStudioData(): Promise<void> {
  try {
    localStorage.removeItem(LS_TASKS);
    localStorage.removeItem(LS_AVAILABILITY);
  } catch {
    // Ignore
  }
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_MEDIA, STORE_TASKS], 'readwrite');
      tx.objectStore(STORE_MEDIA).clear();
      tx.objectStore(STORE_TASKS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveMediaThumbnailsBatch(
  thumbnails: Record<string, string>
): Promise<void> {
  const entries = Object.entries(thumbnails);
  if (entries.length === 0) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const [id, thumbnailDataUrl] of entries) {
        if (!thumbnailDataUrl) continue;
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as MediaRecord | undefined;
          store.put({
            id,
            thumbnailDataUrl,
            blob: existing?.blob ?? null,
            mimeType: existing?.mimeType ?? 'image/jpeg',
          });
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB failure gracefully
  }
}

export interface StudioBackupPayload {
  version: number;
  exportedAt: string;
  scope?: 'month' | 'all';
  period?: {
    year: string;
    monthFolder: string;
  };
  includesThumbnails?: boolean;
  settings: StudioSettings;
  designers: Designer[];
  availability: AvailabilitySchedule;
  tasks: AssetTask[];
  thumbnails?: Record<string, string>;
}

export type BackupSaveOutcome =
  | { status: 'saved'; fileName: string }
  | { status: 'downloaded'; fileName: string; fallbackReason?: string }
  | { status: 'cancelled' };

export async function downloadJsonBackup(
  payload: StudioBackupPayload,
  suggestedFileName?: string
): Promise<BackupSaveOutcome> {
  const stamp = new Date().toISOString().slice(0, 10);
  const suggestedName = suggestedFileName || `snapdesk-backup-${stamp}.json`;
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });

  const win = window as Window & {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: { description?: string; accept: Record<string, string[]> }[];
    }) => Promise<FileSystemFileHandle>;
  };

  let fallbackReason: string | undefined;

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'SnapDesk JSON Backup',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { status: 'saved', fileName: handle.name || suggestedName };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
      fallbackReason =
        'Folder picker is blocked in embedded frames; open in a standalone tab or installed app to choose any folder.';
    }
  } else {
    fallbackReason =
      'Your browser does not support direct folder save dialogs; saved via standard browser download.';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  a.click();
  URL.revokeObjectURL(url);
  return { status: 'downloaded', fileName: suggestedName, fallbackReason };
}

export function downloadTasksCsv(tasks: AssetTask[], designers: Designer[]): void {
  const designerMap = new Map(designers.map((d) => [d.id, d.name]));
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const headers = [
    'ID',
    'Title',
    'File Name',
    'Format',
    'Year',
    'Month',
    'Day',
    'Hour Tier',
    'Assigned Designer',
    'Neki',
    'Neki For Designer',
    'Status',
    'Client',
    'Tags',
    'Folder Path',
    'Created At',
    'Completed At',
  ];

  const rows = tasks.map((t) => [
    t.id,
    t.title,
    t.fileName,
    t.format.toUpperCase(),
    t.year,
    t.monthFolder,
    t.dayFolder,
    `${t.hourTier} Hour`,
    t.assignedTo ? (designerMap.get(t.assignedTo) ?? t.assignedTo) : 'Unassigned',
    t.isNeki ? 'Yes' : 'No',
    t.nekiFromDesignerId
      ? (designerMap.get(t.nekiFromDesignerId) ?? t.nekiFromDesignerId)
      : '',
    t.status,
    t.clientName,
    t.tags.join('; '),
    t.relativePath,
    t.createdAt,
    t.completedAt ?? '',
  ]);

  const csv = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `snapdesk-asset-index-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
