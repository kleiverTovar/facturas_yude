import { Building2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { formatRifInput, getRifPrefix, isValidRif } from '../lib/format';
import type { RifPrefix, Supplier } from '../types';

interface SuppliersViewProps {
  suppliers: Supplier[];
  onCreate: (payload: { rif: string; name: string }) => Promise<void>;
  onUpdate: (id: number, payload: { rif: string; name: string }) => Promise<void>;
  onDelete: (supplier: Supplier) => void;
}

export function SuppliersView({ suppliers, onCreate, onUpdate, onDelete }: SuppliersViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [rifPrefix, setRifPrefix] = useState<RifPrefix>('J');
  const [rif, setRif] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (item) => item.rif.toLowerCase().includes(q) || item.name.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const openCreate = () => {
    setEditing(null);
    setRifPrefix('J');
    setRif('');
    setName('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (supplier: Supplier) => {
    const prefix = getRifPrefix(supplier.rif);
    setEditing(supplier);
    setRifPrefix(prefix);
    setRif(formatRifInput(supplier.rif, prefix));
    setName(supplier.name);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const formattedRif = formatRifInput(rif, rifPrefix);
    if (!isValidRif(formattedRif)) {
      setError(`El RIF debe tener 9 dígitos con formato ${rifPrefix}-12345678-9.`);
      return;
    }
    if (!name.trim()) {
      setError('El nombre es obligatorio.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = { rif: formattedRif, name: name.trim() };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el proveedor.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Proveedores guardados
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Directorio local para autocompletar rápidamente RIF y nombre al registrar facturas.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Nuevo proveedor
        </button>
      </div>

      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 bg-slate-50/60">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por RIF o nombre..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">RIF</th>
                <th className="py-3 px-4">Nombre / Razón Social</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-12 px-6 text-center">
                    <Building2 className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">
                      {suppliers.length === 0
                        ? 'Aún no tienes proveedores guardados'
                        : 'No hay coincidencias'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Puedes agregarlos aquí o activar "Guardar proveedor" en el modal de factura.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-slate-50/90 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {supplier.rif}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{supplier.name}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(supplier)}
                          title="Editar proveedor"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(supplier)}
                          title="Eliminar proveedor"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 animate-backdrop-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Editar proveedor' : 'Nuevo proveedor'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">RIF</label>
                <div className="flex gap-1.5">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 shrink-0">
                    {(['J', 'V'] as const).map((prefix) => (
                      <button
                        key={prefix}
                        type="button"
                        onClick={() => {
                          setRifPrefix(prefix);
                          setRif((prev) => formatRifInput(prev, prefix));
                        }}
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
                    value={rif}
                    onChange={(e) => setRif(formatRifInput(e.target.value, rifPrefix))}
                    placeholder={`${rifPrefix}-12345678-9`}
                    maxLength={12}
                    required
                    className="w-full min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nombre / Razón Social
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Inversiones Alpha C.A."
                  required
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
