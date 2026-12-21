import { Building2, Database, FileText, RefreshCw, Settings } from 'lucide-react';
import type { ActiveTab, UpdateInfo } from '../types';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  supplierCount: number;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  installingUpdate: boolean;
}

const navItems: Array<{ id: ActiveTab; label: string; icon: any }> = [
  { id: 'invoices', label: 'Facturas', icon: FileText },
  { id: 'suppliers', label: 'Proveedores', icon: Building2 },
  { id: 'settings', label: 'Configuración', icon: Settings },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  supplierCount,
  updateInfo,
  checkingUpdate,
  onCheckUpdate,
  onInstallUpdate,
  installingUpdate,
}: SidebarProps) {
  return (
    <>
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-100">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-900 tracking-tight">Yude Facturas</h1>
            {updateInfo?.available && (
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Actualización disponible
              </span>
            )}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon: any = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.id === 'suppliers' && supplierCount > 0 && (
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                    {supplierCount}
                  </span>
                )}
              </button>
            );
          })}

          {/* Botón de actualización */}
          <button
            type="button"
            onClick={() => {
              if (updateInfo?.available) onInstallUpdate();
              else onCheckUpdate();
            }}
            disabled={checkingUpdate || installingUpdate}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              checkingUpdate || installingUpdate
                ? 'opacity-60 cursor-not-allowed'
                : updateInfo?.available
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-3">
              {checkingUpdate || installingUpdate ? (
                <RefreshCw className={`h-4 w-4 animate-spin shrink-0`} />
              ) : (
                <svg
                  className={`h-4 w-4 shrink-0 ${updateInfo?.available ? 'text-blue-700' : 'text-slate-400'}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              )}
              {installingUpdate
                ? 'Descargando...'
                : updateInfo?.available
                  ? `Actualizar a v${updateInfo.latestVersion}`
                  : 'Buscar actualización'}
            </span>
            {updateInfo?.available && !installingUpdate ? (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                v{updateInfo.latestVersion}
              </span>
            ) : null}
          </button>
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2.5">
            <Database className="h-4 w-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-700">SQLite Local</p>
              <p className="text-[11px] text-slate-500 truncate">server/data/facturas.db</p>
            </div>
          </div>
        </div>
      </aside>

      <header className="lg:hidden sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <FileText className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-slate-900">Yude Facturas</span>
          </div>
          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon: any = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>
    </>
  );
}
