import type {
  ExchangeRateInfo,
  Invoice,
  InvoiceFilters,
  InvoicePayload,
  InvoiceSummary,
  Settings,
  Supplier,
} from '../types';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly duplicated?: boolean,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Error de red (${response.status})`;
    const duplicated = response.status === 409 || /duplicad/i.test(message);
    throw new ApiError(message, response.status, duplicated);
  }

  return data as T;
}

export const api = {
  async listInvoices(
    filters: InvoiceFilters,
  ): Promise<{ invoices: Invoice[]; summary: InvoiceSummary }> {
    const params = new URLSearchParams();
    if (filters.search.trim()) params.set('search', filters.search.trim());
    if (filters.currency) params.set('currency', filters.currency);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    const query = params.toString();
    return request(`/api/invoices${query ? `?${query}` : ''}`);
  },

  async createInvoice(
    payload: InvoicePayload,
  ): Promise<{ invoice: Invoice; supplierSaved: boolean }> {
    return request('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateInvoice(
    id: number,
    payload: InvoicePayload,
  ): Promise<{ invoice: Invoice; supplierSaved: boolean }> {
    return request(`/api/invoices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteInvoice(id: number): Promise<void> {
    return request(`/api/invoices/${id}`, { method: 'DELETE' });
  },

  async listSuppliers(search = ''): Promise<{ suppliers: Supplier[] }> {
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return request(`/api/suppliers${query}`);
  },

  async createSupplier(payload: { rif: string; name: string }): Promise<{ supplier: Supplier }> {
    return request('/api/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateSupplier(
    id: number,
    payload: { rif: string; name: string },
  ): Promise<{ supplier: Supplier }> {
    return request(`/api/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteSupplier(id: number): Promise<void> {
    return request(`/api/suppliers/${id}`, { method: 'DELETE' });
  },

  async getSettings(): Promise<Settings> {
    return request('/api/settings');
  },

  async updateSettings(payload: { iva_rate: number }): Promise<Settings> {
    return request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async getExchangeRate(refresh = false, date?: string): Promise<ExchangeRateInfo> {
    const params = new URLSearchParams();
    if (refresh) params.set('refresh', '1');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) params.set('date', date);
    const query = params.toString();
    return request(`/api/exchange-rate${query ? `?${query}` : ''}`);
  },
};
