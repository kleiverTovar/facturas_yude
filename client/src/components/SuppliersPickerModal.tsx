import { Building2, Check, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Supplier } from '../types';

interface SuppliersPickerModalProps {
  suppliers: Supplier[];
  selectedRif: string;
  onSelect: (supplier: Supplier) => void;
  onClose: () => void;
}

export function SuppliersPickerModal({
  suppliers,
  selectedRif,
  onSelect,
  onClose,
}: SuppliersPickerModalProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (item) => item.rif.toLowerCase().includes(q) || item.name.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 animate-backdrop-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Proveedores guardados</h3>
              <p className="text-xs text-slate-500">
                Selecciona uno para autocompletar el RIF y el nombre
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            aria-label="Cerrar lista de proveedores"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 bg-slate-50/70">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por RIF o nombre..."
              autoFocus
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <Building2 className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                {suppliers.length === 0
                  ? 'Aún no hay proveedores guardados'
                  : 'Sin resultados para esta búsqueda'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {suppliers.length === 0
                  ? 'Activa el botón "Guardar proveedor" al registrar una factura.'
                  : 'Intenta con otro RIF o nombre.'}
              </p>
            </div>
          ) : (
            filtered.map((supplier) => {
              const isSelected = supplier.rif.toUpperCase() === selectedRif.trim().toUpperCase();
              return (
                <button
                  key={supplier.id}
                  type="button"
                  onClick={() => onSelect(supplier)}
                  className={`w-full flex items-center justify-between gap-3 px-5 py-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{supplier.name}</p>
                    <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                      {supplier.rif}
                    </p>
                  </div>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 shrink-0">
                      <Check className="h-3 w-3" />
                      Actual
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-blue-600 shrink-0">Seleccionar</span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
