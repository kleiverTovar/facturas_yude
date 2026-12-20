import { Percent, Save } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { formatDateTime, formatMoney, roundMoney } from '../lib/format';
import { UpdateChecker } from './UpdateChecker';

interface SettingsViewProps {
  ivaRate: number;
  updatedAt: string | null;
  onSaveIvaRate: (rate: number) => Promise<void>;
}

export function SettingsView({ ivaRate, updatedAt, onSaveIvaRate }: SettingsViewProps) {
  const [input, setInput] = useState(String(ivaRate));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInput(String(ivaRate));
  }, [ivaRate]);

  const parsed = Number(input.replace(',', '.'));
  const previewRate = Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : ivaRate;
  const exampleBase = 100;
  const exampleIva = roundMoney((exampleBase * previewRate) / 100);
  const exampleTotal = roundMoney(exampleBase + exampleIva);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setError('Ingresa un porcentaje válido entre 0 y 100.');
      return;
    }

    setSaving(true);
    try {
      await onSaveIvaRate(roundMoney(parsed));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el IVA.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">Configuración</h2>
        <p className="text-sm text-slate-500 mt-1">
          Parámetros globales del sistema guardados en la base de datos local.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Percent className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Porcentaje de IVA predeterminado
            </h3>
            <p className="text-xs text-slate-500">
              Se aplica automáticamente a las nuevas facturas registradas.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="max-w-xs">
            <label
              htmlFor="iva-rate-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tasa de IVA (%)
            </label>
            <div className="relative">
              <input
                id="iva-rate-input"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white pl-3 pr-9 py-2.5 text-base font-mono font-semibold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                %
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Vista previa de cálculo (ejemplo)
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-mono tabular-nums">
              <span className="text-slate-600">
                Base: <strong className="text-slate-900">{formatMoney(exampleBase, 'USD')}</strong>
              </span>
              <span className="text-slate-600">
                IVA ({previewRate}%):{' '}
                <strong className="text-slate-900">{formatMoney(exampleIva, 'USD')}</strong>
              </span>
              <span className="text-blue-700">
                Total: <strong>{formatMoney(exampleTotal, 'USD')}</strong>
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Última actualización: <span className="text-slate-600">{formatDateTime(updatedAt)}</span>
          </p>
        </div>

        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            Las facturas ya registradas conservan el IVA con el que fueron guardadas.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar IVA'}
          </button>
        </div>
      </form>

      <UpdateChecker />
    </div>
  );
}
