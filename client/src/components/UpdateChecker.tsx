import { Download, RefreshCw, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { UpdateStatusPayload } from '../global';
import { api } from '../lib/api';

const bridge = () => (typeof window !== 'undefined' ? window.yudeApp : undefined);

function describeStatus(status: UpdateStatusPayload): string | null {
  switch (status.state) {
    case 'checking':
      return 'Buscando actualizaciones…';
    case 'available':
      return `Versión ${status.version ?? 'nueva'} disponible. Confirma la descarga en la ventana que apareció.`;
    case 'not-available':
      return 'Ya tienes la última versión disponible.';
    case 'downloading':
      return `Descargando actualización… ${status.percent ?? 0}%`;
    case 'downloaded':
      return `Versión ${status.version ?? 'nueva'} lista para instalarse.`;
    case 'error':
      return status.message ?? 'No se pudo comprobar si hay actualizaciones.';
    case 'disabled':
      return status.message ?? 'Las actualizaciones automáticas solo funcionan en la app instalada.';
    default:
      return null;
  }
}

export function UpdateChecker() {
  const [version, setVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdateStatusPayload>({ state: 'idle' });

  useEffect(() => {
    let active = true;
    const appBridge = bridge();

    if (appBridge) {
      appBridge
        .getVersion()
        .then((value) => {
          if (active) setVersion(value);
        })
        .catch(() => {});

      const unsubscribe = appBridge.onUpdateStatus((payload) => {
        if (active) setStatus(payload);
      });
      return () => {
        active = false;
        unsubscribe?.();
      };
    }

    api
      .getHealth()
      .then((health) => {
        if (active && health.version && health.version !== 'dev') setVersion(health.version);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const appBridge = bridge();
  const busy = status.state === 'checking' || status.state === 'downloading';
  const message = describeStatus(status);

  const handleCheck = async () => {
    if (!appBridge || busy) return;
    try {
      const result = await appBridge.checkForUpdates();
      if (result.state === 'disabled') {
        setStatus({
          state: 'disabled',
          message: result.message ?? 'Las actualizaciones automáticas solo funcionan en la app instalada.',
        });
      }
    } catch {
      setStatus({
        state: 'error',
        message: 'No se pudo comprobar si hay actualizaciones. Revisa tu conexión a internet.',
      });
    }
  };

  const handleInstall = async () => {
    if (!appBridge) return;
    try {
      const result = await appBridge.installUpdate();
      if (!result.ok && result.message) {
        setStatus({ state: 'error', message: result.message });
      }
    } catch {
      setStatus({
        state: 'error',
        message: 'No se pudo iniciar la instalación de la actualización.',
      });
    }
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          <Download className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Versión y actualizaciones</h3>
          <p className="text-xs text-slate-500">
            {version ? `Versión instalada: v${version}.` : 'Consulta la versión instalada.'}
          </p>
        </div>
      </div>

      <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-slate-500">
            {message ??
              'La aplicación comprueba si hay versiones nuevas al abrirse y cada 4 horas.'}
          </p>
          {status.state === 'downloading' && (
            <div className="mt-2 h-1.5 w-full max-w-xs rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${status.percent ?? 0}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status.state === 'downloaded' && (
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar e instalar
            </button>
          )}
          <button
            type="button"
            onClick={handleCheck}
            disabled={!appBridge || busy}
            title={
              appBridge
                ? 'Buscar actualizaciones'
                : 'Disponible solo en la aplicación instalada'
            }
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'Comprobando…' : 'Buscar actualizaciones'}
          </button>
        </div>
      </div>
    </div>
  );
}
