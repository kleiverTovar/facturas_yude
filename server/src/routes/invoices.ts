import { Router } from 'express';
import { db, getIvaRate, isDuplicateInvoiceError, roundMoney } from '../db.js';
import { isRealISODate } from '../lib/dates.js';
import { escapeLike, normalizeKey } from '../lib/text.js';
import { invoiceCreateSchema, invoiceUpdateSchema } from '../schemas.js';
import { getBcvExchangeRateByDate } from '../services/bcv.js';

export const invoicesRouter = Router();

interface InvoiceRow {
  id: number;
  date: string;
  issue_date: string;
  supplier_rif: string;
  supplier_name: string;
  invoice_number: string;
  control_number: string;
  client_name: string;
  currency: 'USD' | 'BS';
  amount_type: 'taxable' | 'exempt' | 'both';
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

interface DuplicateMatch {
  id: number;
  date: string;
  issue_date: string;
  supplier_rif: string;
  supplier_name: string;
  invoice_number: string;
  control_number: string;
  total_amount: number;
}

/**
 * Busca una factura ya registrada con la misma clave (RIF + N° factura + N° control).
 * Se usa antes de insertar/editar para responder 409 con los datos de la existente.
 */
function findDuplicateInvoice(params: {
  supplierRif: string;
  invoiceNumber: string;
  controlNumber: string;
  excludeId?: number;
}): DuplicateMatch | null {
  const row = db
    .prepare(`
      SELECT id, date, issue_date, supplier_rif, supplier_name, invoice_number,
             control_number, total_amount
      FROM invoices
      WHERE supplier_rif = ?
        AND invoice_number = ?
        AND control_number = ?
        AND id <> ?
      LIMIT 1
    `)
    .get(
      params.supplierRif,
      params.invoiceNumber,
      params.controlNumber,
      params.excludeId ?? 0,
    ) as DuplicateMatch | undefined;
  return row ?? null;
}

function duplicateResponse(res: import('express').Response, existing: DuplicateMatch): void {
  const fecha = existing.issue_date || existing.date;
  res.status(409).json({
    error:
      `Ya existe una factura con el mismo RIF, N° de factura y N° de control ` +
      `(factura #${existing.id}, registrada el ${formatIsoToLatam(fecha)}).`,
    code: 'DUPLICATE_INVOICE',
    existing,
  });
}

function upsertSupplier(rif: string, name: string, now: string): void {
  const normalizedRif = rif.toUpperCase();
  db.prepare(`
    INSERT INTO suppliers (rif, name, created_at, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(rif) DO UPDATE SET
      name = excluded.name,
      updated_at = excluded.updated_at
  `).run(normalizedRif, name, now, now);
}

function computeTotals(params: {
  amountType: 'taxable' | 'exempt' | 'both';
  taxableInput: number;
  exemptInput: number;
  ivaRate: number;
  currency: 'USD' | 'BS';
  exchangeRate: number;
}) {
  const taxableBase =
    params.amountType === 'exempt' ? 0 : roundMoney(params.taxableInput);
  const exemptBase =
    params.amountType === 'taxable' ? 0 : roundMoney(params.exemptInput);
  const ivaAmount =
    params.amountType === 'exempt'
      ? 0
      : roundMoney((taxableBase * params.ivaRate) / 100);
  const totalAmount = roundMoney(taxableBase + ivaAmount + exemptBase);

  const safeRate = params.exchangeRate > 0 ? params.exchangeRate : 0;
  const convertedTotal =
    safeRate > 0
      ? params.currency === 'USD'
        ? roundMoney(totalAmount * safeRate)
        : roundMoney(totalAmount / safeRate)
      : 0;

  return {
    taxableBase,
    exemptBase,
    ivaAmount,
    totalAmount,
    exchangeRate: safeRate,
    convertedTotal,
  };
}

invoicesRouter.get('/', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const currency = typeof req.query.currency === 'string' ? req.query.currency.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    conditions.push(`(
      invoice_number LIKE ? ESCAPE '\\' OR
      control_number LIKE ? ESCAPE '\\' OR
      supplier_rif LIKE ? ESCAPE '\\' OR
      supplier_name LIKE ? ESCAPE '\\' OR
      client_name LIKE ? ESCAPE '\\'
    )`);
    const like = `%${escapeLike(search)}%`;
    params.push(like, like, like, like, like);
  }

  if (currency === 'USD' || currency === 'BS') {
    conditions.push('currency = ?');
    params.push(currency);
  }

  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    conditions.push('date >= ?');
    params.push(from);
  }

  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    conditions.push('date <= ?');
    params.push(to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM invoices ${whereClause} ORDER BY date DESC, id DESC`)
    .all(...params) as unknown as InvoiceRow[];

  const summary = rows.reduce(
    (acc, row) => {
      if (row.currency === 'USD') {
        acc.totalUsd = roundMoney(acc.totalUsd + row.total_amount);
        acc.totalIvaUsd = roundMoney(acc.totalIvaUsd + row.iva_amount);
        acc.totalExemptUsd = roundMoney(acc.totalExemptUsd + (row.exempt_base || 0));
        acc.countUsd += 1;
      } else {
        acc.totalBs = roundMoney(acc.totalBs + row.total_amount);
        acc.totalIvaBs = roundMoney(acc.totalIvaBs + row.iva_amount);
        acc.totalExemptBs = roundMoney(acc.totalExemptBs + (row.exempt_base || 0));
        acc.countBs += 1;
      }
      return acc;
    },
    {
      count: rows.length,
      totalUsd: 0,
      countUsd: 0,
      totalBs: 0,
      countBs: 0,
      totalIvaUsd: 0,
      totalIvaBs: 0,
      totalExemptUsd: 0,
      totalExemptBs: 0,
    },
  );

  res.json({ invoices: rows, summary });
});

function formatIsoToLatam(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getAmountTypeLabel(type: InvoiceRow['amount_type']): string {
  if (type === 'exempt') return 'Base exenta';
  if (type === 'both') return 'Ambos';
  return 'Base imponible';
}

invoicesRouter.get('/export', async (req, res) => {
  const mode = req.query.mode === 'month' ? 'month' : 'range';
  let fromDate = '';
  let toDate = '';
  let periodLabel = '';
  let fileSlug = '';

  if (mode === 'month') {
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({ error: 'Selecciona un mes válido (YYYY-MM).' });
      return;
    }
    const [yearStr, monthStr] = month.split('-');
    const year = Number(yearStr);
    const monthNum = Number(monthStr);
    if (!isRealISODate(`${month}-01`)) {
      res.status(400).json({ error: 'Selecciona un mes válido (YYYY-MM).' });
      return;
    }
    const lastDay = new Date(year, monthNum, 0).getDate();
    fromDate = `${month}-01`;
    toDate = `${month}-${String(lastDay).padStart(2, '0')}`;
    periodLabel = `Mes ${monthStr}/${yearStr}`;
    fileSlug = `mes-${month}`;
  } else {
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
      !isRealISODate(from) ||
      !isRealISODate(to)
    ) {
      res.status(400).json({ error: 'Selecciona ambas fechas válidas (Desde y Hasta).' });
      return;
    }
    if (from > to) {
      res.status(400).json({ error: 'La fecha "Desde" no puede ser mayor que "Hasta".' });
      return;
    }
    fromDate = from;
    toDate = to;
    periodLabel = `${formatIsoToLatam(from)} al ${formatIsoToLatam(to)}`;
    fileSlug = `${from}_a_${to}`;
  }

  const rows = db
    .prepare(`
      SELECT * FROM invoices
      WHERE COALESCE(NULLIF(issue_date, ''), date) >= ?
        AND COALESCE(NULLIF(issue_date, ''), date) <= ?
      ORDER BY COALESCE(NULLIF(issue_date, ''), date) ASC, id ASC
    `)
    .all(fromDate, toDate) as unknown as InvoiceRow[];

  if (rows.length === 0) {
    res.status(404).json({
      error: `No hay facturas con fecha de emisión entre ${formatIsoToLatam(fromDate)} y ${formatIsoToLatam(toDate)}.`,
    });
    return;
  }

  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Yude Facturas';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Facturas', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  sheet.mergeCells('A1:N1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `Registro de Facturas — Emisión: ${periodLabel}`;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 26;

  sheet.getRow(2).height = 8;

  const headers = [
    'Fecha',
    'Fecha Emisión',
    'N° Factura',
    'N° Control',
    'RIF Proveedor',
    'Proveedor / Cliente',
    'Tipo de Monto',
    'Base Imponible (Bs.)',
    'Base Exenta (Bs.)',
    'IVA (%)',
    'IVA (Bs.)',
    'Total (Bs.)',
    'Tasa BCV (Bs./$)',
    'Al Cambio (USD)',
  ];

  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
      bottom: { style: 'thin', color: { argb: 'FF1E3A8A' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  let sumTaxable = 0;
  let sumExempt = 0;
  let sumIva = 0;
  let sumTotalBs = 0;
  let sumTotalUsd = 0;

  rows.forEach((inv, idx) => {
    const issue = inv.issue_date || inv.date;
    sumTaxable = roundMoney(sumTaxable + (inv.taxable_base || 0));
    sumExempt = roundMoney(sumExempt + (inv.exempt_base || 0));
    sumIva = roundMoney(sumIva + (inv.iva_amount || 0));
    sumTotalBs = roundMoney(sumTotalBs + (inv.total_amount || 0));
    sumTotalUsd = roundMoney(sumTotalUsd + (inv.converted_total || 0));

    const dataRow = sheet.addRow([
      formatIsoToLatam(inv.date),
      formatIsoToLatam(issue),
      inv.invoice_number,
      inv.control_number,
      inv.supplier_rif,
      inv.supplier_name,
      getAmountTypeLabel(inv.amount_type),
      inv.taxable_base || 0,
      inv.exempt_base || 0,
      inv.amount_type === 'exempt' ? 0 : inv.iva_rate,
      inv.iva_amount || 0,
      inv.total_amount || 0,
      inv.exchange_rate || 0,
      inv.converted_total || 0,
    ]);

    const isEven = idx % 2 === 1;
    dataRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colNumber >= 8 && colNumber <= 14) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });

    dataRow.getCell(8).numFmt = '#,##0.00';
    dataRow.getCell(9).numFmt = '#,##0.00';
    dataRow.getCell(10).numFmt = '0.00"%"';
    dataRow.getCell(11).numFmt = '#,##0.00';
    dataRow.getCell(12).numFmt = '#,##0.00';
    dataRow.getCell(13).numFmt = '#,##0.0000';
    dataRow.getCell(14).numFmt = '"$"#,##0.00';
  });

  const totalsRow = sheet.addRow([
    'TOTALES',
    `${rows.length} fact.`,
    '',
    '',
    '',
    '',
    '',
    sumTaxable,
    sumExempt,
    '',
    sumIva,
    sumTotalBs,
    '',
    sumTotalUsd,
  ]);
  totalsRow.height = 24;
  totalsRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFDBEAFE' },
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF1E3A8A' } },
      bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
    };
    if (colNumber >= 8) {
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  });
  totalsRow.getCell(8).numFmt = '#,##0.00';
  totalsRow.getCell(9).numFmt = '#,##0.00';
  totalsRow.getCell(11).numFmt = '#,##0.00';
  totalsRow.getCell(12).numFmt = '#,##0.00';
  totalsRow.getCell(14).numFmt = '"$"#,##0.00';

  const colWidths = [13, 15, 16, 16, 16, 32, 16, 20, 18, 10, 16, 18, 18, 18];
  colWidths.forEach((width, i) => {
    sheet.getColumn(i + 1).width = width;
  });

  const filename = `facturas_${fileSlug}.xlsx`;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  await workbook.xlsx.write(res);
  res.end();
});

invoicesRouter.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de factura inválido' });
    return;
  }

  const row = db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(id) as
    | InvoiceRow
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Factura no encontrada' });
    return;
  }

  res.json({ invoice: row });
});

invoicesRouter.post('/', async (req, res) => {
  const parsed = invoiceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Datos de factura inválidos',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const data = parsed.data;
  const invoiceNumber = normalizeKey(data.invoice_number);
  const controlNumber = normalizeKey(data.control_number);

  const duplicate = findDuplicateInvoice({
    supplierRif: data.supplier_rif,
    invoiceNumber,
    controlNumber,
  });
  if (duplicate) {
    duplicateResponse(res, duplicate);
    return;
  }

  const ivaRate = getIvaRate();
  let rateToSave = data.exchange_rate ?? 0;
  if (!rateToSave || rateToSave <= 0) {
    const bcv = await getBcvExchangeRateByDate(data.date, false);
    rateToSave = bcv.rate;
  }

  const calc = computeTotals({
    amountType: data.amount_type,
    taxableInput: data.taxable_base,
    exemptInput: data.exempt_base,
    ivaRate,
    currency: 'BS',
    exchangeRate: rateToSave,
  });

  const normalizedRif = data.supplier_rif.toUpperCase();
  const clientName = data.client_name?.trim() || data.supplier_name;
  const issueDate = data.issue_date?.trim() || data.date;
  const now = new Date().toISOString();

  let result;
  try {
    result = db
      .prepare(`
        INSERT INTO invoices (
          date, issue_date, supplier_rif, supplier_name, invoice_number, control_number,
          client_name, currency, amount_type, taxable_base, exempt_base,
          iva_rate, iva_amount, total_amount, exchange_rate, converted_total,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        data.date,
        issueDate,
        normalizedRif,
        data.supplier_name,
        invoiceNumber,
        controlNumber,
        clientName,
        'BS',
        data.amount_type,
        calc.taxableBase,
        calc.exemptBase,
        ivaRate,
        calc.ivaAmount,
        calc.totalAmount,
        calc.exchangeRate,
        calc.convertedTotal,
        now,
        now,
      );
  } catch (err) {
    if (isDuplicateInvoiceError(err)) {
      const existing = findDuplicateInvoice({
        supplierRif: normalizedRif,
        invoiceNumber,
        controlNumber,
      });
      if (existing) {
        duplicateResponse(res, existing);
        return;
      }
      res.status(409).json({
        error: 'Ya existe una factura con el mismo RIF, N° de factura y N° de control.',
        code: 'DUPLICATE_INVOICE',
      });
      return;
    }
    throw err;
  }

  if (data.save_supplier) {
    upsertSupplier(normalizedRif, data.supplier_name, now);
  }

  const created = db
    .prepare(`SELECT * FROM invoices WHERE id = ?`)
    .get(Number(result.lastInsertRowid)) as unknown as InvoiceRow;

  res.status(201).json({ invoice: created, supplierSaved: Boolean(data.save_supplier) });
});

invoicesRouter.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de factura inválido' });
    return;
  }

  const existing = db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(id) as
    | InvoiceRow
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Factura no encontrada' });
    return;
  }

  const parsed = invoiceUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Datos de factura inválidos',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const data = parsed.data;
  const invoiceNumber = normalizeKey(data.invoice_number);
  const controlNumber = normalizeKey(data.control_number);

  const duplicate = findDuplicateInvoice({
    supplierRif: data.supplier_rif,
    invoiceNumber,
    controlNumber,
    excludeId: id,
  });
  if (duplicate) {
    duplicateResponse(res, duplicate);
    return;
  }

  const ivaRate = data.iva_rate ?? existing.iva_rate;
  const rateToSave =
    data.exchange_rate !== undefined && data.exchange_rate > 0
      ? data.exchange_rate
      : existing.exchange_rate;

  const calc = computeTotals({
    amountType: data.amount_type,
    taxableInput: data.taxable_base,
    exemptInput: data.exempt_base,
    ivaRate,
    currency: 'BS',
    exchangeRate: rateToSave,
  });

  const normalizedRif = data.supplier_rif.toUpperCase();
  const clientName = data.client_name?.trim() || data.supplier_name;
  const issueDate = data.issue_date?.trim() || existing.issue_date || data.date;
  const now = new Date().toISOString();

  try {
    db.prepare(`
      UPDATE invoices SET
        date = ?,
        issue_date = ?,
        supplier_rif = ?,
        supplier_name = ?,
        invoice_number = ?,
        control_number = ?,
        client_name = ?,
        currency = ?,
        amount_type = ?,
        taxable_base = ?,
        exempt_base = ?,
        iva_rate = ?,
        iva_amount = ?,
        total_amount = ?,
        exchange_rate = ?,
        converted_total = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      data.date,
      issueDate,
      normalizedRif,
      data.supplier_name,
      invoiceNumber,
      controlNumber,
      clientName,
      'BS',
      data.amount_type,
      calc.taxableBase,
      calc.exemptBase,
      ivaRate,
      calc.ivaAmount,
      calc.totalAmount,
      calc.exchangeRate,
      calc.convertedTotal,
      now,
      id,
    );
  } catch (err) {
    if (isDuplicateInvoiceError(err)) {
      const conflict = findDuplicateInvoice({
        supplierRif: normalizedRif,
        invoiceNumber,
        controlNumber,
        excludeId: id,
      });
      if (conflict) {
        duplicateResponse(res, conflict);
        return;
      }
      res.status(409).json({
        error: 'Ya existe una factura con el mismo RIF, N° de factura y N° de control.',
        code: 'DUPLICATE_INVOICE',
      });
      return;
    }
    throw err;
  }

  if (data.save_supplier) {
    upsertSupplier(normalizedRif, data.supplier_name, now);
  }

  const updated = db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(id) as unknown as InvoiceRow;
  res.json({ invoice: updated, supplierSaved: Boolean(data.save_supplier) });
});

invoicesRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de factura inválido' });
    return;
  }

  const result = db.prepare(`DELETE FROM invoices WHERE id = ?`).run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Factura no encontrada' });
    return;
  }

  res.status(204).send();
});
