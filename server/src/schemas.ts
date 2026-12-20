import { z } from 'zod';
import { MIN_INVOICE_DATE, isFutureISODate, isRealISODate } from './lib/dates.js';
import { normalizeKey, normalizeName } from './lib/text.js';

/** Límites defensivos: evitan montos absurdos por errores de digitación. */
const MAX_AMOUNT = 9_999_999_999.99;
const MAX_EXCHANGE_RATE = 1_000_000;

export const currencySchema = z.enum(['BS'], {
  errorMap: () => ({ message: 'Los montos se registran en Bolívares (Bs.)' }),
});
export const amountTypeSchema = z.enum(['taxable', 'exempt', 'both'], {
  errorMap: () => ({ message: 'El tipo de monto debe ser imponible, exento o ambos' }),
});

export const rifSchema = z
  .string({ required_error: 'El RIF es obligatorio' })
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => /^[JV]-\d{8}-\d$/.test(value),
    'El RIF debe tener el formato J-12345678-9 o V-12345678-9',
  );

/** Fecha obligatoria: real (no 31/02), desde 2000 y no futura. */
const isoDateField = (label: string) =>
  z
    .string({ required_error: `${label} es obligatoria` })
    .trim()
    .refine((value) => value.length > 0, `${label} es obligatoria`)
    .refine(isRealISODate, `${label} no es una fecha válida`)
    .refine((value) => value >= MIN_INVOICE_DATE, `${label} no puede ser anterior a ${MIN_INVOICE_DATE}`)
    .refine((value) => !isFutureISODate(value), `${label} no puede ser futura`);

/** Fecha opcional (se usa la fecha de registro si viene vacía). */
const optionalIsoDateField = (label: string) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? '').trim())
    .refine((value) => value === '' || isRealISODate(value), `${label} no es una fecha válida`)
    .refine(
      (value) => value === '' || value >= MIN_INVOICE_DATE,
      `${label} no puede ser anterior a ${MIN_INVOICE_DATE}`,
    )
    .refine((value) => value === '' || !isFutureISODate(value), `${label} no puede ser futura`);

/** N° de factura / control: mayúsculas, sin espacios sobrantes, longitud y caracteres válidos. */
const documentNumberField = (label: string) =>
  z
    .string({ required_error: `${label} es obligatorio` })
    .transform((value) => normalizeKey(value ?? ''))
    .refine((value) => value.length > 0, `${label} es obligatorio`)
    .refine((value) => value.length <= 50, `${label} no puede superar 50 caracteres`)
    .refine(
      (value) => /^[A-Z0-9][A-Z0-9\-/._ ]*$/.test(value),
      `${label} solo admite letras, números, guiones, puntos, barras y espacios`,
    );

const partyNameField = (label: string) =>
  z
    .string({ required_error: `${label} es obligatorio` })
    .transform((value) => normalizeName(value ?? ''))
    .refine((value) => value.length >= 2, `${label} debe tener al menos 2 caracteres`)
    .refine((value) => value.length <= 150, `${label} no puede superar 150 caracteres`)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), `${label} contiene caracteres no permitidos`);

const optionalPartyNameField = (label: string) =>
  z
    .string()
    .optional()
    .transform((value) => normalizeName(value ?? ''))
    .refine(
      (value) => value === '' || value.length >= 2,
      `${label} debe tener al menos 2 caracteres`,
    )
    .refine((value) => value.length <= 150, `${label} no puede superar 150 caracteres`)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), `${label} contiene caracteres no permitidos`);

const amountField = (label: string) =>
  z
    .coerce.number({ invalid_type_error: `${label} debe ser un número` })
    .finite(`${label} no es un número válido`)
    .min(0, `${label} no puede ser negativa`)
    .max(MAX_AMOUNT, `${label} supera el monto máximo permitido`);

/** 0 o vacío = "usar la tasa BCV de la fecha"; negativo o absurdo = error. */
const exchangeRateField = z
  .coerce.number({ invalid_type_error: 'La tasa de cambio debe ser un número' })
  .finite('La tasa de cambio no es válida')
  .min(0, 'La tasa de cambio no puede ser negativa')
  .max(MAX_EXCHANGE_RATE, 'La tasa de cambio supera el máximo permitido')
  .optional()
  .transform((value) => (value && value > 0 ? value : undefined));

const baseInvoiceFields = {
  date: isoDateField('La fecha'),
  issue_date: optionalIsoDateField('La fecha de emisión'),
  supplier_rif: rifSchema,
  supplier_name: partyNameField('El nombre del proveedor / cliente'),
  invoice_number: documentNumberField('El N° de factura'),
  control_number: documentNumberField('El N° de control'),
  client_name: optionalPartyNameField('El nombre del cliente'),
  currency: currencySchema.optional().default('BS'),
  amount_type: amountTypeSchema.optional().default('taxable'),
  taxable_base: amountField('La base imponible').default(0),
  exempt_base: amountField('La base exenta').default(0),
  exchange_rate: exchangeRateField,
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
  if (data.amount_type !== 'both' && data.taxable_base <= 0 && data.exempt_base <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['taxable_base'],
      message: 'Debes indicar un monto mayor a 0',
    });
  }
}

export const invoiceCreateSchema = z.object(baseInvoiceFields).superRefine(validateAmountsByType);

export const invoiceUpdateSchema = z
  .object({
    ...baseInvoiceFields,
    iva_rate: z.coerce
      .number({ invalid_type_error: 'El IVA debe ser un número' })
      .finite('El IVA no es válido')
      .min(0, 'El IVA no puede ser negativo')
      .max(100, 'El IVA no puede superar 100%')
      .optional(),
  })
  .superRefine(validateAmountsByType);

export const supplierSchema = z.object({
  rif: rifSchema,
  name: partyNameField('El nombre'),
});

export const settingsUpdateSchema = z.object({
  iva_rate: z.coerce
    .number({ invalid_type_error: 'El IVA debe ser un número' })
    .finite('El IVA no es válido')
    .min(0, 'El IVA no puede ser negativo')
    .max(100, 'El IVA no puede superar 100%'),
});
