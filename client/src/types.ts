export type Currency = 'USD' | 'BS';
export type AmountType = 'taxable' | 'exempt' | 'both';
export type RifPrefix = 'J' | 'V';

export interface Invoice {
  id: number;
  date: string;
  issue_date: string;
  supplier_rif: string;
  supplier_name: string;
  invoice_number: string;
  control_number: string;
  client_name: string;
  currency: Currency;
  amount_type: AmountType;
  taxable_base: number;
  exempt_base: number;
  iva_rate: number;
  iva_amount: number;
  total_amount: number;
  exchange_rate: number;
  converted_total: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceSummary {
  count: number;
  totalUsd: number;
  countUsd: number;
  totalBs: number;
  countBs: number;
  totalIvaUsd: number;
  totalIvaBs: number;
  totalExemptUsd: number;
  totalExemptBs: number;
}

export interface InvoicePayload {
  date: string;
  issue_date: string;
  supplier_rif: string;
  supplier_name: string;
  invoice_number: string;
  control_number: string;
  client_name: string;
  currency: Currency;
  amount_type: AmountType;
  taxable_base: number;
  exempt_base: number;
  iva_rate?: number;
  exchange_rate?: number;
  save_supplier?: boolean;
}

export interface InvoiceFilters {
  search: string;
  currency: '' | Currency;
  from: string;
  to: string;
}

export interface Supplier {
  id: number;
  rif: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface Settings {
  iva_rate: number;
  updated_at: string | null;
}

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  latestUrl: string | null;
  releasedAt: string | null;
  notes: string | null;
  downloadSizeBytes?: number;
}

export interface ExchangeRateInfo {
  rate: number;
  date: string | null;
  requestedDate?: string | null;
  source: string;
  cached: boolean;
  exactMatch?: boolean;
  warning?: string;
}

export type ActiveTab = 'invoices' | 'suppliers' | 'settings';
