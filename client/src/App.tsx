import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { InvoiceModal } from './components/InvoiceModal';
import { InvoicesView } from './components/InvoicesView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SuppliersView } from './components/SuppliersView';
import { api, ApiError } from './lib/api';
import { checkForUpdates, requestDownloadUpdate } from './lib/updater';
import type {
  ActiveTab,
  ExchangeRateInfo,
  Invoice,
  InvoiceFilters,
  InvoicePayload,
  InvoiceSummary,
  Settings,
  Supplier,
  UpdateInfo,
} from './types';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

const emptySummary: InvoiceSummary = {
  count: 0,
  totalUsd: 0,
  countUsd: 0,
  totalBs: 0,
  countBs: 0,
  totalIvaUsd: 0,
  totalIvaBs: 0,
  totalExemptUsd: 0,
  totalExemptBs: 0,
};

const emptyExchangeRate: ExchangeRateInfo = {
  rate: 0,
  date: null,
  source: 'BCV',
  cached: false,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summary, setSummary] = useState<InvoiceSummary>(emptySummary);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [settings, setSettings] = useState<Settings>({ iva_rate: 16, updated_at: null });
  const [exchangeRate, setExchangeRate] = useState<ExchangeRateInfo>(emptyExchangeRate);
  const [refreshingRate, setRefreshingRate] = useState(false);
  const [filters, setFilters] = useState<InvoiceFilters>({
    search: '',
    currency: '',
    from: '',
    to: '',
  });
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const updateCheckDoneRef = useRef(false);

  const showToast = useCallback((type: ToastState['type'], message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadSuppliersAndSettings = useCallback(async () => {
    try {
      const [suppliersRes, settingsRes] = await Promise.all([
        api.listSuppliers(),
        api.getSettings(),
      ]);
      setSuppliers(suppliersRes.suppliers);
      setSettings(settingsRes);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con la API local. Verifica que el servidor esté encendido.',
      );
    }
  }, [showToast]);

  const loadInvoices = useCallback(
    async (activeFilters: InvoiceFilters) => {
      setLoadingInvoices(true);
      try {
        const res = await api.listInvoices(activeFilters);
        setInvoices(res.invoices);
        setSummary(res.summary);
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Error al cargar las facturas.',
        );
      } finally {
        setLoadingInvoices(false);
      }
    },
    [showToast],
  );

  const loadExchangeRate = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshingRate(true);
      try {
        const rateInfo = await api.getExchangeRate(refresh);
        setExchangeRate(rateInfo);
        if (refresh && rateInfo.rate > 0 && !rateInfo.warning) {
          showToast('success', 'Tasa oficial BCV actualizada.');
        } else if (refresh && rateInfo.warning) {
          showToast('error', rateInfo.warning);
        }
      } catch (err) {
        if (refresh) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'No se pudo consultar la tasa BCV.',
          );
        }
      } finally {
        if (refresh) setRefreshingRate(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    loadSuppliersAndSettings();
    loadExchangeRate(false);
  }, [loadSuppliersAndSettings, loadExchangeRate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadInvoices(filters);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [filters, loadInvoices]);

  const handleOpenCreate = () => {
    setEditingInvoice(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    setModalOpen(true);
  };

  const handleSubmitInvoice = async (payload: InvoicePayload, editingId: number | null) => {
    try {
      const res =
        editingId !== null
          ? await api.updateInvoice(editingId, payload)
          : await api.createInvoice(payload);

      await Promise.all([loadInvoices(filters), res.supplierSaved ? loadSuppliersAndSettings() : null]);

      if (editingId !== null) {
        showToast(
          'success',
          res.supplierSaved
            ? 'Factura actualizada y proveedor guardado.'
            : 'Factura actualizada correctamente.',
        );
      } else {
        showToast(
          'success',
          res.supplierSaved
            ? 'Factura registrada y proveedor guardado.'
            : 'Factura registrada correctamente.',
        );
      }
    } catch (err) {
      if (err instanceof ApiError && err.duplicated) {
        showToast('error', err.message);
      } else {
        showToast(
          'error',
          err instanceof Error ? err.message : 'No se pudo guardar la factura.',
        );
      }
    }
  };

  const handleDeleteInvoice = async (invoice: Invoice) => {
    const confirmed = window.confirm(
      `¿Eliminar la factura ${invoice.invoice_number} de ${invoice.supplier_name}?`,
    );
    if (!confirmed) return;

    try {
      await api.deleteInvoice(invoice.id);
      await loadInvoices(filters);
      showToast('success', 'Factura eliminada.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar la factura.',
      );
    }
  };

  const handleCreateSupplier = async (payload: { rif: string; name: string }) => {
    await api.createSupplier(payload);
    await loadSuppliersAndSettings();
    showToast('success', 'Proveedor guardado.');
  };

  const handleUpdateSupplier = async (id: number, payload: { rif: string; name: string }) => {
    await api.updateSupplier(id, payload);
    await loadSuppliersAndSettings();
    showToast('success', 'Proveedor actualizado.');
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    const confirmed = window.confirm(`¿Eliminar al proveedor ${supplier.name} (${supplier.rif})?`);
    if (!confirmed) return;

    try {
      await api.deleteSupplier(supplier.id);
      await loadSuppliersAndSettings();
      showToast('success', 'Proveedor eliminado.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar el proveedor.',
      );
    }
  };

  const handleSaveIvaRate = async (ivaRate: number) => {
    const updated = await api.updateSettings({ iva_rate: ivaRate });
    setSettings(updated);
    showToast('success', `IVA predeterminado actualizado a ${updated.iva_rate}%.`);
  };

  const checkAppUpdates = useCallback(
    async (silent = false) => {
      if (updateCheckDoneRef.current && !silent) return;
      setCheckingUpdate(true);
      try {
        const info = await checkForUpdates();
        if (info.available && info.latestUrl) {
          setUpdateInfo(info);
          if (!silent) {
            showToast(
              'success',
              `Nueva versión disponible v${info.latestVersion}. Haz clic en "Actualizar" para descargarla.`,
            );
          }
        } else if (!silent) {
          showToast('success', 'Ya tienes la versión más reciente.');
        }
      } catch (err) {
        if (!silent) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'No se pudo buscar actualizaciones.',
          );
        }
      } finally {
        setCheckingUpdate(false);
        updateCheckDoneRef.current = true;
      }
    },
    [showToast],
  );

  const installUpdate = async () => {
    if (!updateInfo?.latestUrl) return;
    setInstallingUpdate(true);
    try {
      // Solicitar al proceso principal de Electron que descargue el ZIP.
      const success = await requestDownloadUpdate(updateInfo.latestUrl);
      if (success) {
        showToast(
          'success',
          'Actualización descargada. Cierra la aplicación para instalarla.',
        );
        setUpdateInfo(null);
      } else {
        showToast('error', 'No se pudo descargar la actualización.');
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Error al descargar la actualización.',
      );
    } finally {
      setInstallingUpdate(false);
    }
  };

  useEffect(() => {
    checkAppUpdates(false);
  }, [checkAppUpdates]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        supplierCount={suppliers.length}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        onCheckUpdate={() => checkAppUpdates(true)}
        onInstallUpdate={installUpdate}
        installingUpdate={installingUpdate}
      />

      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activeTab === 'invoices' && (
            <InvoicesView
              invoices={invoices}
              summary={summary}
              filters={filters}
              ivaRate={settings.iva_rate}
              exchangeRate={exchangeRate}
              refreshingRate={refreshingRate}
              loading={loadingInvoices}
              onRefreshRate={() => loadExchangeRate(true)}
              onFiltersChange={setFilters}
              onOpenCreate={handleOpenCreate}
              onOpenEdit={handleOpenEdit}
              onDelete={handleDeleteInvoice}
              onNotify={showToast}
            />
          )}
          {activeTab === 'suppliers' && (
            <SuppliersView
              suppliers={suppliers}
              onCreate={handleCreateSupplier}
              onUpdate={handleUpdateSupplier}
              onDelete={handleDeleteSupplier}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              ivaRate={settings.iva_rate}
              updatedAt={settings.updated_at}
              onSaveIvaRate={handleSaveIvaRate}
            />
          )}
        </div>
      </main>

      {modalOpen && (
        <InvoiceModal
          ivaRate={settings.iva_rate}
          suppliers={suppliers}
          todayRate={exchangeRate}
          refreshingRate={refreshingRate}
          onRefreshTodayRate={() => loadExchangeRate(true)}
          editingInvoice={editingInvoice}
          onClose={() => {
            setModalOpen(false);
            setEditingInvoice(null);
          }}
          onSubmit={handleSubmitInvoice}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-modal-in">
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 shadow-lg text-sm font-medium ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 rounded p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
              aria-label="Cerrar notificación"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
