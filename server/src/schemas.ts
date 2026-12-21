import { z } from 'zod';

export const currencySchema = z.enum(['USD', 'BS']);
export const amountTypeSchema = z.enum(['taxable', 'exempt', 'both']);

export const rifSchema = z
  .string()
  .trim()
  .regex(/^[JV]-\d{8}-\d$/, 'El RIF debe tener el formato J-12345678-9 o V-12345678-9');

const baseInvoiceFields = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (use YYYY-MM-DD)'),
  issue_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de emisión inválida (use YYYY-MM-DD)')
    .optional(),
  supplier_rif: rifSchema,
  supplier_name: z
    .string()
    .trim()
    .min(2, 'El nombre del proveedor / cliente es obligatorio')
    .max(150),
  invoice_number: z.string().trim().min(1, 'El N° de factura es obligatorio').max(50),
  control_number: z
    .string()
    .trim()
    .min(1, 'El N° de control es obligatorio')
    .max(50)
    .transform((v) => v.toUpperCase()),
  client_name: z.string().trim().max(150).optional(),
  currency: currencySchema.optional().default('BS'),
  amount_type: amountTypeSchema.optional().default('taxable'),
  taxable_base: z.coerce.number().finite().min(0, 'La base imponible no puede ser negativa').default(0),
  exempt_base: z.coerce.number().finite().min(0, 'La base exenta no puede ser negativa').default(0),
  exchange_rate: z.coerce.number().finite().min(0).optional(),
  save_supplier: z.boolean().optional().default(false),
};

function validateAmountsByType(
  data: { amount_type: 'taxable' | 'exempt' | 'both'; taxable_base: number; exempt_base: number },
  ctx: z.RefinementCtx,
): void {
  if ((data.amount_type === 'taxable' || data.amount_type === 'both') && data.taxable_base <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['taxable_base'],
      message: 'La base imponible debe ser mayor a 0',
    });
  }
  if ((data.amount_type === 'exempt' || data.amount_type === 'both') && data.exempt_base <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['exempt_base'],
      message: 'La base exenta debe ser mayor a 0',
    });
  }
}

export const invoiceCreateSchema = z.object(baseInvoiceFields).superRefine(validateAmountsByType);

export const invoiceUpdateSchema = z
  .object({
    ...baseInvoiceFields,
    iva_rate: z.coerce.number().finite().min(0).max(100).optional(),
  })
  .superRefine(validateAmountsByType);

export const supplierSchema = z.object({
  rif: rifSchema,
  name: z.string().trim().min(2, 'El nombre es obligatorio').max(150),
});

export const settingsUpdateSchema = z.object({
  iva_rate: z.coerce
    .number()
    .finite()
    .min(0, 'El IVA no puede ser negativo')
    .max(100, 'El IVA no puede superar 100%'),
});
