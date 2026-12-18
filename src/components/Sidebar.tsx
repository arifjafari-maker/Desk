import React, { useRef } from 'react';
import {
  Archive,
  Download,
  FolderTree,
  History,
  LayoutGrid,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { ActiveView } from '../types/studio';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  totalTasks: number;
  pendingCount: number;
  completedCount: number;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearAll: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'distribution', label: 'Daily Distribution', icon: LayoutGrid },
  { id: 'team', label: 'Team & Capacity', icon: Users },
  { id: 'neki', label: 'Neki History', icon: History },
  { id: 'folders', label: 'Folder Structure', icon: FolderTree },
  { id: 'archive', label: 'Asset Archive', icon: Archive },
];

export function Sidebar({
  activeView,
  onSelectView,
  totalTasks,
  pendingCount,
  completedCount,
  onExportBackup,
  onImportBackup,
  onClearAll,
  isMobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleBackupChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
    }
    e.target.value = '';
  };

  const content = (
    <aside className="flex h-full w-64 flex-col justify-between border-r border-slate-200 bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            SnapDesk
          </span>
          <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            Offline
          </span>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="Workspace Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mx-3 mt-2 border-t border-slate-200 pt-4 px-2">
          <p className="text-xs font-medium text-slate-500">Local Index Summary</p>
          <dl className="mt-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Indexed assets</dt>
              <dd className="font-mono font-medium text-slate-900 tabular-nums">{totalTasks}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Pending / Active</dt>
              <dd className="font-mono font-medium text-amber-700 tabular-nums">{pendingCount}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Completed</dt>
              <dd className="font-mono font-medium text-emerald-700 tabular-nums">{completedCount}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="border-t border-slate-200 p-3 space-y-1.5">
        <PWAInstallButton />
        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleBackupChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={onExportBackup}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <span>Export JSON Backup</span>
        </button>
        <button
          type="button"
          onClick={() => backupInputRef.current?.click()}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          <span>Restore JSON Backup</span>
        </button>
        {totalTasks > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>Clear Local Index</span>
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{content}</div>
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
