import { Calendar, CalendarRange, ChevronDown, Download, FileSpreadsheet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getTodayISO } from '../lib/format';

interface ExportExcelDropdownProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function ExportExcelDropdown({ onSuccess, onError }: ExportExcelDropdownProps) {
  const today = getTodayISO();
  const currentMonth = today.slice(0, 7);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(currentMonth);
  const [fromDate, setFromDate] = useState(`${currentMonth}-01`);
  const [toDate, setToDate] = useState(today);
  const [downloading, setDownloading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleDownload = async () => {
    if (mode === 'month' && !/^\d{4}-\d{2}$/.test(month)) {
      onError('Selecciona un mes válido.');
      return;
    }
    if (mode === 'range') {
      if (!fromDate || !toDate) {
        onError('Selecciona las fechas "Desde" y "Hasta".');
        return;
      }
      if (fromDate > toDate) {
        onError('La fecha "Desde" no puede ser mayor que "Hasta".');
        return;
      }
    }

    const params = new URLSearchParams({ mode });
    if (mode === 'month') {
      params.set('month', month);
    } else {
      params.set('from', fromDate);
      params.set('to', toDate);
    }

    setDownloading(true);
    try {
      const response = await fetch(`/api/invoices/export?${params.toString()}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          typeof body?.error === 'string' ? body.error : 'No se pudo generar el archivo Excel.',
        );
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `facturas_${mode === 'month' ? month : `${fromDate}_a_${toDate}`}.xlsx`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setOpen(false);
      onSuccess(`Excel descargado: ${filename}`);
    } catch (err) {
      onError(
        err instanceof TypeError
          ? 'No se pudo conectar con el servidor local para generar el Excel.'
          : err instanceof Error
            ? err.message
            : 'Error al exportar Excel.',
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 active:scale-[0.99] transition-all cursor-pointer shrink-0"
      >
        <FileSpreadsheet className="h-4 w-4" />
        Exportar Excel
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl z-30 overflow-hidden animate-modal-in">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <p className="text-sm font-semibold text-slate-900">Descargar reporte Excel</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Filtra las facturas según su <strong>Fecha de emisión</strong>.
            </p>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('month')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'month'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                Por mes
              </button>
              <button
                type="button"
                onClick={() => setMode('range')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'range'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                Por fechas
              </button>
            </div>

            {mode === 'month' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Selecciona el mes
                </label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Desde</label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Hasta</label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Generando Excel...' : 'Descargar .xlsx'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
