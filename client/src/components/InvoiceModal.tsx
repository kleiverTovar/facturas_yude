import {
  Bookmark,
  BookmarkCheck,
  BookUser,
  Calculator,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  X,
} from 'lucide-react';
import { type FormEvent, type KeyboardEvent as ReactKeyboardEvent, useEffect, useState } from 'react';
import { ApiError, api } from '../lib/api';
import {
  formatAmountPOS,
  formatControlInput,
  formatDate,
  formatExchangeRate,
  formatMoney,
  formatNumberInput,
  formatRifInput,
  getRifPrefix,
  getTodayISO,
  isValidRif,
  parseAmountInput,
  roundMoney,
} from '../lib/format';
import type {
  AmountType,
  ExchangeRateInfo,
  Invoice,
  InvoicePayload,
  RifPrefix,
  Supplier,
} from '../types';
import { SuppliersPickerModal } from './SuppliersPickerModal';

interface InvoiceModalProps {
  ivaRate: number;
  suppliers: Supplier[];
  todayRate: ExchangeRateInfo;
  refreshingRate: boolean;
  onRefreshTodayRate: () => Promise<void>;
  editingInvoice: Invoice | null;
  onClose: () => void;
  onSubmit: (payload: InvoicePayload, editingId: number | null) => Promise<void>;
}

interface AmountInputProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  error?: string;
}

function PosAmountInput({ label, value, onChange, error }: AmountInputProps) {
  const stepAmount = (delta: number) => {
    const current = parseAmountInput(value);
    const next = Math.max(0, roundMoney(current + delta));
    onChange(formatNumberInput(next));
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      stepAmount(event.shiftKey ? 0.01 : 1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      stepAmount(event.shiftKey ? -0.01 : -1);
    }
  };

  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1.5">{label}</label>
      <div className="relative flex items-stretch">
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(formatAmountPOS(e.target.value))}
          onKeyDown={handleKeyDown}
          placeholder="0,00"
          className="w-full rounded-lg border border-slate-200 bg-white pl-3 pr-8 py-2 text-sm font-mono font-medium text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        <div className="absolute right-1 inset-y-1 flex flex-col justify-center">
          <button
            type="button"
            onClick={() => stepAmount(1)}
            tabIndex={-1}
            aria-label={`Aumentar ${label}`}
            className="flex h-3.5 w-5 items-center justify-center rounded-t text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <ChevronUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => stepAmount(-1)}
            tabIndex={-1}
            aria-label={`Disminuir ${label}`}
            className="flex h-3.5 w-5 items-center justify-center rounded-b text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-[11px] font-medium text-red-600">{error}</p>}
    </div>
  );
}

const amountTypeOptions: Array<{ id: AmountType; label: string }> = [
  { id: 'taxable', label: 'Base imponible' },
  { id: 'exempt', label: 'Base exenta' },
  { id: 'both', label: 'Ambos' },
];

export function InvoiceModal({
  ivaRate,
  suppliers,
  todayRate,
  refreshingRate,
  onRefreshTodayRate,
  editingInvoice,
  onClose,
  onSubmit,
}: InvoiceModalProps) {
  const todayISO = getTodayISO();
  const [date, setDate] = useState(editingInvoice?.date ?? todayISO);
  const [issueDate, setIssueDate] = useState(
    editingInvoice?.issue_date || editingInvoice?.date || todayISO,
  );
  const [dateRate, setDateRate] = useState<ExchangeRateInfo>(
    editingInvoice && editingInvoice.exchange_rate > 0
      ? {
          rate: editingInvoice.exchange_rate,
          date: editingInvoice.date,
          source: 'Tasa registrada',
          cached: true,
          exactMatch: true,
        }
      : todayRate,
  );
  const [loadingDateRate, setLoadingDateRate] = useState(false);

  const [rifPrefix, setRifPrefix] = useState<RifPrefix>(
    editingInvoice ? getRifPrefix(editingInvoice.supplier_rif) : 'J',
  );
  const [supplierRif, setSupplierRif] = useState(
    editingInvoice
      ? formatRifInput(editingInvoice.supplier_rif, getRifPrefix(editingInvoice.supplier_rif))
      : '',
  );
  const [partyName, setPartyName] = useState(
    editingInvoice?.supplier_name ?? editingInvoice?.client_name ?? '',
  );
  const [invoiceNumber, setInvoiceNumber] = useState(editingInvoice?.invoice_number ?? '');
  const [controlNumber, setControlNumber] = useState(
    editingInvoice ? formatControlInput(editingInvoice.control_number) : '',
  );
  const [amountType, setAmountType] = useState<AmountType>(
    editingInvoice?.amount_type ?? 'taxable',
  );
  const [taxableInput, setTaxableInput] = useState(
    editingInvoice ? formatNumberInput(editingInvoice.taxable_base) : '0,00',
  );
  const [exemptInput, setExemptInput] = useState(
    editingInvoice ? formatNumberInput(editingInvoice.exempt_base ?? 0) : '0,00',
  );
  const [saveSupplier, setSaveSupplier] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});

  // Al corregir cualquier campo se limpian los errores del servidor de ese formulario.
  useEffect(() => {
    setFieldErrors({});
  }, [date, issueDate, invoiceNumber, controlNumber, supplierRif, partyName, taxableInput, exemptInput, amountType]);

  const fieldError = (name: string) => {
    const message = fieldErrors[name]?.[0];
    if (!message) return null;
    return <p className="mt-1 text-[11px] font-medium text-red-600">{message}</p>;
  };

  // Al cambiar la fecha del modal, buscar automáticamente la tasa BCV de ese día
  useEffect(() => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    // Si estamos editando y el usuario no ha cambiado la fecha original, conservar la tasa guardada
    if (editingInvoice && date === editingInvoice.date && editingInvoice.exchange_rate > 0) {
      setDateRate({
        rate: editingInvoice.exchange_rate,
        date: editingInvoice.date,
        source: 'Tasa registrada',
        cached: true,
        exactMatch: true,
      });
      return;
    }

    if (date >= todayISO) {
      setDateRate(todayRate);
      return;
    }

    let cancelled = false;
    setLoadingDateRate(true);
    api
      .getExchangeRate(false, date)
      .then((info) => {
        if (!cancelled) setDateRate(info);
      })
      .catch(() => {
        if (!cancelled) setDateRate(todayRate);
      })
      .finally(() => {
        if (!cancelled) setLoadingDateRate(false);
      });

    return () => {
      cancelled = true;
    };
  }, [date, todayISO, todayRate, editingInvoice]);

  const effectiveIvaRate = editingInvoice ? editingInvoice.iva_rate : ivaRate;
  const activeRate = dateRate.rate;

  const taxableBase =
    amountType === 'exempt' ? 0 : roundMoney(Math.max(0, parseAmountInput(taxableInput)));
  const exemptBase =
    amountType === 'taxable' ? 0 : roundMoney(Math.max(0, parseAmountInput(exemptInput)));
  const ivaAmount = amountType === 'exempt' ? 0 : roundMoney((taxableBase * effectiveIvaRate) / 100);
  const taxableSubtotalWithIva = roundMoney(taxableBase + ivaAmount);
  const totalAmount = roundMoney(taxableSubtotalWithIva + exemptBase);
  const convertedUsd = activeRate > 0 ? roundMoney(totalAmount / activeRate) : 0;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pickerOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, pickerOpen]);

  const handleRifPrefixChange = (nextPrefix: RifPrefix) => {
    setRifPrefix(nextPrefix);
    setSupplierRif((prev) => formatRifInput(prev, nextPrefix));
  };

  const handleSelectSupplier = (supplier: Supplier) => {
    const prefix = getRifPrefix(supplier.rif);
    setRifPrefix(prefix);
    setSupplierRif(formatRifInput(supplier.rif, prefix));
    setPartyName(supplier.name);
    setSaveSupplier(false);
    setPickerOpen(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const formattedRif = formatRifInput(supplierRif, rifPrefix);
    const cleanPartyName = partyName.trim();
    const cleanControl = formatControlInput(controlNumber.trim());

    if (!date) {
      setError('La fecha es obligatoria.');
      return;
    }
    if (date > todayISO) {
      setError('La fecha no puede ser futura.');
      return;
    }
    if (!issueDate) {
      setError('La fecha de emisión es obligatoria.');
      return;
    }
    if (issueDate > todayISO) {
      setError('La fecha de emisión no puede ser futura.');
      return;
    }
    if (!isValidRif(formattedRif)) {
      setError(`El RIF del proveedor debe tener 9 dígitos con formato ${rifPrefix}-12345678-9.`);
      return;
    }
    if (!cleanPartyName) {
      setError('El nombre del proveedor / cliente es obligatorio.');
      return;
    }
    if (!invoiceNumber.trim()) {
      setError('El N° de factura es obligatorio.');
      return;
    }
    if (!cleanControl) {
      setError('El N° de control es obligatorio.');
      return;
    }
    if ((amountType === 'taxable' || amountType === 'both') && taxableBase <= 0) {
      setError('Ingresa una base imponible válida mayor a 0,00.');
      return;
    }
    if ((amountType === 'exempt' || amountType === 'both') && exemptBase <= 0) {
      setError('Ingresa una base exenta válida mayor a 0,00.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        {
          date,
          issue_date: issueDate,
          supplier_rif: formattedRif,
          supplier_name: cleanPartyName,
          invoice_number: invoiceNumber.trim(),
          control_number: cleanControl,
          client_name: cleanPartyName,
          currency: 'BS',
          amount_type: amountType,
          taxable_base: taxableBase,
          exempt_base: exemptBase,
          ...(editingInvoice ? { iva_rate: effectiveIvaRate } : {}),
          exchange_rate: activeRate > 0 ? activeRate : undefined,
          save_supplier: saveSupplier,
        },
        editingInvoice?.id ?? null,
      );
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setFieldErrors(err.details);
      }
      setError(err instanceof Error ? err.message : 'No se pudo guardar la factura.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4 animate-backdrop-in"
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-modal-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                {editingInvoice ? 'Editar factura' : 'Registrar nueva factura'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Montos registrados en <strong>Bolívares (Bs.)</strong> · IVA vigente:{' '}
                <span className="font-medium tabular-nums">{effectiveIvaRate}%</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              aria-label="Cerrar modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Datos del documento
                </h3>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-full px-2.5 py-1">
                  <span className="font-mono tabular-nums">
                    {todayRate.rate > 0
                      ? `Tasa hoy (BCV): Bs. ${formatExchangeRate(todayRate.rate)}`
                      : 'Tasa hoy (BCV): N/D'}
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshTodayRate}
                    disabled={refreshingRate}
                    title="Actualizar tasa BCV de hoy"
                    className="hover:text-emerald-900 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${refreshingRate ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Fecha <span className="text-slate-400 font-normal">(automática)</span>
                  </label>
                  <input
                    type="date"
                    value={date}
                    max={todayISO}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {fieldError('date')}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Fecha de emisión
                  </label>
                  <input
                    type="date"
                    value={issueDate}
                    max={todayISO}
                    onChange={(e) => setIssueDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {fieldError('issue_date')}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    N° de Factura
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="Ej. 00001234"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {fieldError('invoice_number')}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    N° de Control
                  </label>
                  <input
                    type="text"
                    value={controlNumber}
                    onChange={(e) => setControlNumber(formatControlInput(e.target.value))}
                    placeholder="Ej. 00-A001234"
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {fieldError('control_number')}
                </div>
              </div>
            </section>

            <section className="space-y-3 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Proveedor / Cliente
                </h3>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  <BookUser className="h-3.5 w-3.5" />
                  Proveedores guardados ({suppliers.length})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    RIF de Proveedor
                  </label>
                  <div className="flex gap-1.5">
                    <div
                      className="inline-flex rounded-lg bg-slate-100 p-0.5 shrink-0"
                      role="group"
                      aria-label="Tipo de RIF"
                    >
                      {(['J', 'V'] as const).map((prefix) => (
                        <button
                          key={prefix}
                          type="button"
                          onClick={() => handleRifPrefixChange(prefix)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-all cursor-pointer ${
                            rifPrefix === prefix
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {prefix}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={supplierRif}
                      onChange={(e) => setSupplierRif(formatRifInput(e.target.value, rifPrefix))}
                      placeholder={`${rifPrefix}-12345678-9`}
                      maxLength={12}
                      required
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  {fieldError('supplier_rif')}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Proveedor / Cliente
                  </label>
                  <input
                    type="text"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="Ej. Distribuidora Central C.A."
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {fieldError('supplier_name')}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSaveSupplier((prev) => !prev)}
                aria-pressed={saveSupplier}
                className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  saveSupplier
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {saveSupplier ? (
                    <BookmarkCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Bookmark className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <span>
                    <span className="block text-xs font-semibold">Guardar proveedor</span>
                    <span className="block text-[11px] opacity-80">
                      {saveSupplier
                        ? 'Activado: se guardará el RIF y nombre al registrar la factura.'
                        : 'Desactivado: no se guardará en la lista de proveedores.'}
                    </span>
                  </span>
                </span>
                <span
                  className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors shrink-0 ${
                    saveSupplier ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            </section>

            <section className="space-y-4 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                <div className="flex items-center gap-2">
                  <Calculator className="h-3.5 w-3.5 text-slate-500" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Cálculo de montos
                  </h3>
                </div>

                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  {amountTypeOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setAmountType(option.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                        amountType === option.id
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(amountType === 'taxable' || amountType === 'both') && (
                  <PosAmountInput
                    label="Base Imponible (Bs.)"
                    value={taxableInput}
                    onChange={setTaxableInput}
                    error={fieldErrors.taxable_base?.[0]}
                  />
                )}

                {(amountType === 'taxable' || amountType === 'both') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      IVA ({effectiveIvaRate}%)
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-700 tabular-nums">
                      {formatMoney(ivaAmount, 'BS')}
                    </div>
                  </div>
                )}

                {amountType === 'both' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Subtotal (Base Imponible + IVA)
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono font-medium text-slate-800 tabular-nums">
                      {formatMoney(taxableSubtotalWithIva, 'BS')}
                    </div>
                  </div>
                )}

                {(amountType === 'exempt' || amountType === 'both') && (
                  <PosAmountInput
                    label="Base Exenta (Bs.)"
                    value={exemptInput}
                    onChange={setExemptInput}
                    error={fieldErrors.exempt_base?.[0]}
                  />
                )}
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">
                    Total factura
                  </p>
                  <p className="text-[11px] text-blue-700/80 mt-0.5">
                    {amountType === 'exempt'
                      ? 'Solo base exenta (sin IVA).'
                      : amountType === 'both'
                        ? 'Subtotal imponible con IVA + base exenta.'
                        : `Base imponible + IVA (${effectiveIvaRate}%).`}
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="text-xl font-mono font-bold text-blue-900 tabular-nums">
                    {formatMoney(totalAmount, 'BS')}
                  </p>
                  <p className="text-xs font-mono font-medium text-blue-700 tabular-nums mt-0.5">
                    {loadingDateRate
                      ? 'Consultando tasa de la fecha...'
                      : activeRate > 0
                        ? `Al cambio (${formatDate(date)} · ${formatExchangeRate(
                            activeRate,
                          )}): ${formatMoney(convertedUsd, 'USD')}`
                        : 'Tasa BCV no disponible'}
                  </p>
                  {dateRate.warning && !loadingDateRate && (
                    <p className="text-[11px] text-amber-700 mt-0.5">{dateRate.warning}</p>
                  )}
                </div>
              </div>
            </section>
          </form>

          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 shadow-xs cursor-pointer"
            >
              {submitting
                ? 'Guardando...'
                : editingInvoice
                  ? 'Guardar cambios'
                  : 'Registrar factura'}
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <SuppliersPickerModal
          suppliers={suppliers}
          selectedRif={supplierRif}
          onSelect={handleSelectSupplier}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  );
}
