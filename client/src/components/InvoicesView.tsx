import {
  ChevronDown,
  FileText,
  Filter,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDate, formatExchangeRate, formatMoney, getTodayISO, roundMoney } from '../lib/format';
import type { ExchangeRateInfo, Invoice, InvoiceFilters, InvoiceSummary } from '../types';
import { ExportExcelDropdown } from './ExportExcelDropdown';

const PAGE_SIZE = 20;

interface InvoicesViewProps {
  invoices: Invoice[];
  summary: InvoiceSummary;
  filters: InvoiceFilters;
  ivaRate: number;
  exchangeRate: ExchangeRateInfo;
  refreshingRate: boolean;
  loading: boolean;
  onRefreshRate: () => Promise<void>;
  onFiltersChange: (next: InvoiceFilters) => void;
  onOpenCreate: () => void;
  onOpenEdit: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export function InvoicesView({
  invoices,
  summary,
  filters,
  ivaRate,
  exchangeRate,
  refreshingRate,
  loading,
  onRefreshRate,
  onFiltersChange,
  onOpenCreate,
  onOpenEdit,
  onDelete,
  onNotify,
}: InvoicesViewProps) {
  const todayISO = getTodayISO();
  const [usdCalcDate, setUsdCalcDate] = useState(todayISO);
  const [usdCalcRate, setUsdCalcRate] = useState<ExchangeRateInfo>(exchangeRate);
  const [loadingUsdRate, setLoadingUsdRate] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    if (!usdCalcDate || usdCalcDate >= todayISO) {
      setUsdCalcRate(exchangeRate);
      return;
    }

    let cancelled = false;
    setLoadingUsdRate(true);
    api
      .getExchangeRate(false, usdCalcDate)
      .then((info) => {
        if (!cancelled) setUsdCalcRate(info);
      })
      .catch(() => {
        if (!cancelled) setUsdCalcRate(exchangeRate);
      })
      .finally(() => {
        if (!cancelled) setLoadingUsdRate(false);
      });

    return () => {
      cancelled = true;
    };
  }, [usdCalcDate, todayISO, exchangeRate]);

  const totalBs = summary.totalBs;
  const totalUsdAtDate =
    usdCalcRate.rate > 0 ? roundMoney(totalBs / usdCalcRate.rate) : 0;

  const hasFilters = Boolean(filters.search.trim() || filters.from || filters.to);
  const displayedInvoices = hasFilters ? invoices : invoices.slice(0, visibleCount);
  const remainingCount = hasFilters ? 0 : Math.max(0, invoices.length - visibleCount);

  const resetFilters = () => {
    setVisibleCount(PAGE_SIZE);
    onFiltersChange({ search: '', currency: '', from: '', to: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Registro de facturas
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Control centralizado en Bolívares (Bs.) · IVA vigente:{' '}
            <span className="font-semibold text-slate-700 tabular-nums">{ivaRate}%</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <ExportExcelDropdown
            onSuccess={(msg) => onNotify('success', msg)}
            onError={(msg) => onNotify('error', msg)}
          />
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-[0.99] transition-all cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            Registrar factura
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between">
          <p className="text-xs font-medium text-slate-500">Facturas listadas</p>
          <p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
            {summary.count}
          </p>
          <p className="text-xs text-slate-400 mt-1">Registradas en Bolívares</p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between">
          <p className="text-xs font-medium text-slate-500">Total facturado (Bs.)</p>
          <p className="text-2xl font-semibold text-slate-900 mt-2 font-mono tabular-nums">
            {formatMoney(totalBs, 'BS')}
          </p>
          <p className="text-xs text-slate-400 mt-1">Suma con IVA y exento incluidos</p>
        </div>

        <div className="rounded-xl bg-white border border-blue-200 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-blue-700">Total en USD</p>
            <input
              type="date"
              value={usdCalcDate}
              onChange={(e) => setUsdCalcDate(e.target.value)}
              aria-label="Fecha para tasa de cambio USD"
              className="rounded-md border border-blue-200 bg-blue-50/70 px-1.5 py-0.5 text-[11px] font-mono text-blue-900 tabular-nums focus:border-blue-500 focus:outline-none"
            />
          </div>
          <p className="text-2xl font-semibold text-blue-900 mt-2 font-mono tabular-nums">
            {loadingUsdRate
              ? '...'
              : usdCalcRate.rate > 0
                ? formatMoney(totalUsdAtDate, 'USD')
                : 'N/D'}
          </p>
          <p className="text-[11px] text-blue-700/80 mt-1 truncate font-mono tabular-nums">
            {usdCalcRate.rate > 0
              ? `Tasa ${formatDate(usdCalcDate)}: Bs. ${formatExchangeRate(usdCalcRate.rate)}`
              : 'Sin tasa disponible'}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-emerald-200/80 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Tasa oficial del día (BCV)</p>
            <button
              type="button"
              onClick={onRefreshRate}
              disabled={refreshingRate}
              title="Actualizar tasa BCV"
              className="rounded-md p-1 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingRate ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <p className="text-2xl font-semibold text-emerald-700 mt-2 font-mono tabular-nums">
            {exchangeRate.rate > 0 ? `Bs. ${formatExchangeRate(exchangeRate.rate)}` : 'N/D'}
          </p>
          <p className="text-xs text-slate-400 mt-1 truncate">
            {exchangeRate.warning
              ? exchangeRate.warning
              : exchangeRate.cached
                ? 'Caché local BCV'
                : 'Actualizada desde BCV oficial'}
          </p>
        </div>
      </section>

      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <Filter className="h-3.5 w-3.5" />
              Filtros
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Limpiar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
                placeholder="Buscar por N° factura, control, RIF o proveedor..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <input
                type="date"
                value={filters.from}
                onChange={(e) => onFiltersChange({ ...filters, from: e.target.value })}
                aria-label="Fecha desde"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <input
                type="date"
                value={filters.to}
                onChange={(e) => onFiltersChange({ ...filters, to: e.target.value })}
                aria-label="Fecha hasta"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Fecha emisión</th>
                <th className="py-3 px-4">Factura / Control</th>
                <th className="py-3 px-4">Proveedor / Cliente</th>
                <th className="py-3 px-4 text-right">Bases</th>
                <th className="py-3 px-4 text-right">IVA</th>
                <th className="py-3 px-4 text-right">Tasa cambiaria</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading && invoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    Cargando facturas...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 px-6 text-center">
                    <FileText className="h-9 w-9 text-slate-300 mx-auto mb-2.5" />
                    <p className="text-sm font-medium text-slate-700">
                      {hasFilters
                        ? 'No se encontraron facturas con esos filtros'
                        : 'Aún no hay facturas registradas'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {hasFilters
                        ? 'Prueba modificando o limpiando los filtros.'
                        : 'Haz clic en "Registrar factura" para agregar la primera.'}
                    </p>
                  </td>
                </tr>
              ) : (
                displayedInvoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="hover:bg-slate-50/90 transition-colors group"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                      {formatDate(invoice.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                      {formatDate(invoice.issue_date || invoice.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-mono font-medium text-slate-900 tabular-nums">
                        {invoice.invoice_number}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        Ctrl: {invoice.control_number}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <p className="font-medium text-slate-900 truncate max-w-[240px]">
                        {invoice.supplier_name}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        {invoice.supplier_rif}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {invoice.taxable_base > 0 && (
                        <p className="font-mono text-slate-700 tabular-nums">
                          {formatMoney(invoice.taxable_base, invoice.currency)}
                        </p>
                      )}
                      {invoice.exempt_base > 0 && (
                        <p className="text-xs font-mono text-amber-700 tabular-nums">
                          Ex: {formatMoney(invoice.exempt_base, invoice.currency)}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <p className="font-mono text-slate-700 tabular-nums">
                        {formatMoney(invoice.iva_amount, invoice.currency)}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {invoice.amount_type === 'exempt' ? 'Exenta' : `${invoice.iva_rate}%`}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <p className="font-mono text-slate-700 tabular-nums">
                        {invoice.exchange_rate > 0
                          ? `Bs. ${formatExchangeRate(invoice.exchange_rate)}`
                          : '—'}
                      </p>
                      {invoice.exchange_rate > 0 && (
                        <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {formatMoney(
                            invoice.converted_total,
                            invoice.currency === 'USD' ? 'BS' : 'USD',
                          )}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(invoice.total_amount, invoice.currency)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenEdit(invoice)}
                          title="Editar factura"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(invoice)}
                          title="Eliminar factura"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {invoices.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50/60">
            <p className="text-xs text-slate-500 tabular-nums">
              Mostrando <strong className="text-slate-700">{displayedInvoices.length}</strong> de{' '}
              <strong className="text-slate-700">{invoices.length}</strong> factura
              {invoices.length === 1 ? '' : 's'}
              {hasFilters ? ' (todas las que coinciden con el filtro)' : ''}
            </p>
            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                Mostrar {Math.min(PAGE_SIZE, remainingCount)} más ({remainingCount} restantes)
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
