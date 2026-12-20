import { Router } from 'express';
import { db } from '../db.js';
import { escapeLike } from '../lib/text.js';
import { supplierSchema } from '../schemas.js';

export const suppliersRouter = Router();

interface SupplierRow {
  id: number;
  rif: string;
  name: string;
  created_at: string;
  updated_at: string;
}

suppliersRouter.get('/', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  let rows: SupplierRow[];
  if (search) {
    const like = `%${escapeLike(search)}%`;
    rows = db
      .prepare(`
        SELECT * FROM suppliers
        WHERE rif LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\'
        ORDER BY name ASC
      `)
      .all(like, like) as unknown as SupplierRow[];
  } else {
    rows = db.prepare(`SELECT * FROM suppliers ORDER BY name ASC`).all() as unknown as SupplierRow[];
  }

  res.json({ suppliers: rows });
});

suppliersRouter.post('/', (req, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Datos del proveedor inválidos',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const normalizedRif = parsed.data.rif.toUpperCase();
  const now = new Date().toISOString();

  const existing = db
    .prepare(`SELECT * FROM suppliers WHERE rif = ?`)
    .get(normalizedRif) as SupplierRow | undefined;
  if (existing) {
    res.status(409).json({
      error: `Ya existe un proveedor con el RIF ${normalizedRif} (${existing.name}).`,
      code: 'DUPLICATE_SUPPLIER',
      existing,
    });
    return;
  }

  db.prepare(`
    INSERT INTO suppliers (rif, name, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(normalizedRif, parsed.data.name, now, now);

  const supplier = db
    .prepare(`SELECT * FROM suppliers WHERE rif = ?`)
    .get(normalizedRif) as unknown as SupplierRow;

  res.status(201).json({ supplier });
});

suppliersRouter.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de proveedor inválido' });
    return;
  }

  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Datos del proveedor inválidos',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const existing = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id) as
    | SupplierRow
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Proveedor no encontrado' });
    return;
  }

  const normalizedRif = parsed.data.rif.toUpperCase();
  const conflict = db
    .prepare(`SELECT id FROM suppliers WHERE rif = ? AND id != ?`)
    .get(normalizedRif, id) as { id: number } | undefined;
  if (conflict) {
    res.status(409).json({ error: 'Ya existe otro proveedor con ese RIF' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE suppliers SET rif = ?, name = ?, updated_at = ?
    WHERE id = ?
  `).run(normalizedRif, parsed.data.name, now, id);

  const updated = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id) as unknown as SupplierRow;
  res.json({ supplier: updated });
});

suppliersRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de proveedor inválido' });
    return;
  }

  const result = db.prepare(`DELETE FROM suppliers WHERE id = ?`).run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Proveedor no encontrado' });
    return;
  }

  res.status(204).send();
});
