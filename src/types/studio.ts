export type HourTier = 1 | 2 | 3 | 4 | 5;

export type FileFormat = 'jpg' | 'jpeg' | 'png' | 'svg' | 'pdf' | 'webp';

export type TaskStatus = 'unassigned' | 'pending' | 'in_progress' | 'completed';

export type AvailabilityType = 'full' | 'half' | 'leave' | 'custom';

export interface Designer {
  id: string;
  name: string;
  role: string;
  dailyCapacityHours: number;
  accentColor: string;
  initials: string;
  isArchived?: boolean;
}

export interface DayAvailabilityEntry {
  type: AvailabilityType;
  customHours?: number;
  note?: string;
}

/** Map of dayKey (e.g. "2027|001. Jan|001. Jan") -> designerId -> DayAvailabilityEntry */
export type AvailabilitySchedule = Record<string, Record<string, DayAvailabilityEntry>>;

export type NekiReason = 'leave' | 'half' | 'manual';

export interface NekiTransfer {
  id: string;
  fromDesignerId: string;
  toDesignerId: string;
  reason: NekiReason;
  note?: string;
  transferredAt: string;
  completedAt?: string | null;
}

export interface AssetTask {
  id: string;
  fileName: string;
  title: string;
  format: FileFormat;
  fileSize: number;
  year: string;        // e.g. "2027"
  monthFolder: string; // e.g. "001. Jan"
  monthNumber: number; // 1..12
  dayFolder: string;   // e.g. "001. Jan"
  dayNumber: number;   // 1..31
  dayKey: string;      // e.g. "2027|001. Jan|001. Jan"
  hourTier: HourTier;  // 1..5
  hourFolder: string;  // e.g. "1 Hour"
  relativePath: string;// e.g. "snap jpegs/2027/001. Jan/001. Jan/1 Hour/acme.png"
  assignedTo: string | null;
  status: TaskStatus;
  clientName: string;
  tags: string[];
  notes: string;
  hasMediaBlob: boolean;
  createdAt: string;
  assignedAt: string | null;
  completedAt: string | null;
  isNeki?: boolean;
  nekiFromDesignerId?: string | null;
  nekiHistory?: NekiTransfer[];
}

export interface StudioSettings {
  rootFolderName: string;
  defaultDailyHours: number;
  activeYear: string;
  activeMonthFolder: string;
  activeDayFolder: string;
}

export type ActiveView = 'distribution' | 'team' | 'neki' | 'folders' | 'archive';

export interface RebalanceSummary {
  reassignedCount: number;
  unassignableCount: number;
  affectedDesigners: string[];
  message: string;
}
