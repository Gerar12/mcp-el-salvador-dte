/**
 * Pure, side-effect-free domain logic for the El Salvador DTE / fiscal MCP server.
 *
 * These functions are deliberately kept free of any MCP / transport concerns so
 * they can be unit-tested directly (see ../test/lib.test.js).
 */

/** El Salvador value-added tax (IVA) rate: 13%. */
export const IVA_RATE = 0.13;

/** Round a number to 2 decimal places (currency precision). */
function round2(value: number): number {
  // `+ Number.EPSILON` nudges values like 1.005 so they round up as expected.
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface IvaResult {
  /** Net amount before IVA. */
  subtotal: number;
  /** The 13% IVA portion. */
  iva: number;
  /** subtotal + iva. */
  total: number;
}

/**
 * Compute El Salvador IVA (13%).
 *
 * - `includesIva = false` (default): `amount` is the net subtotal, IVA is added on top.
 * - `includesIva = true`: `amount` already includes IVA, which is broken out.
 *
 * Values are rounded to 2 decimals and the accounting identity
 * `subtotal + iva === total` always holds.
 */
export function calculateIva(amount: number, includesIva = false): IvaResult {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    throw new Error("amount must be a finite number");
  }

  if (includesIva) {
    const total = round2(amount);
    const subtotal = round2(amount / (1 + IVA_RATE));
    const iva = round2(total - subtotal);
    return { subtotal, iva, total };
  }

  const subtotal = round2(amount);
  const iva = round2(amount * IVA_RATE);
  const total = round2(subtotal + iva);
  return { subtotal, iva, total };
}

export interface DteType {
  /** Two-digit official document type code. */
  code: string;
  /** Official Spanish document type name. */
  name: string;
}

/**
 * The 11 official El Salvador electronic tax document (DTE) types, as defined by
 * the Ministerio de Hacienda "Documento Tributario Electrónico" catalog (CAT-002).
 */
export const DTE_TYPES: readonly DteType[] = [
  { code: "01", name: "Factura (Consumidor Final)" },
  { code: "03", name: "Comprobante de Crédito Fiscal (CCF)" },
  { code: "04", name: "Nota de Remisión" },
  { code: "05", name: "Nota de Crédito" },
  { code: "06", name: "Nota de Débito" },
  { code: "07", name: "Comprobante de Retención" },
  { code: "08", name: "Comprobante de Liquidación" },
  { code: "09", name: "Documento Contable de Liquidación" },
  { code: "11", name: "Factura de Exportación" },
  { code: "14", name: "Factura de Sujeto Excluido" },
  { code: "15", name: "Comprobante de Donación" },
] as const;

export interface DuiResult {
  valid: boolean;
  reason?: string;
}

/** Format for a Salvadoran DUI: 8 digits, a hyphen, then 1 check digit. */
const DUI_REGEX = /^\d{8}-\d$/;

/**
 * Validate a Salvadoran DUI (Documento Único de Identidad).
 *
 * Checks both:
 *   1. Format: `^\d{8}-\d$` (e.g. "01234567-8").
 *   2. The official modulo-10 check digit. The 8 base digits are weighted
 *      9,8,7,6,5,4,3,2 (left to right); the expected check digit is
 *      `(10 - (weightedSum % 10)) % 10`.
 *
 * The check-digit algorithm was verified against known-valid DUIs
 * ("00016297-5" and "01234567-8"). It is nonetheless a best-effort community
 * algorithm, not an official government-published spec — see README.
 */
export function validateDui(dui: unknown): DuiResult {
  if (typeof dui !== "string") {
    return { valid: false, reason: "DUI must be a string" };
  }

  const value = dui.trim();
  if (!DUI_REGEX.test(value)) {
    return {
      valid: false,
      reason:
        "Invalid format: expected 8 digits, a hyphen, then 1 check digit (e.g. 01234567-8)",
    };
  }

  const base = value.slice(0, 8);
  const checkDigit = Number(value.slice(9));

  let weightedSum = 0;
  for (let i = 0; i < 8; i++) {
    weightedSum += Number(base[i]) * (9 - i);
  }
  const expected = (10 - (weightedSum % 10)) % 10;

  if (expected !== checkDigit) {
    return {
      valid: false,
      reason: `Invalid check digit: expected ${expected}, got ${checkDigit}`,
    };
  }

  return { valid: true };
}

export interface NitResult {
  valid: boolean;
  /** The 14 digits re-formatted canonically as NNNN-NNNNNN-NNN-N when valid. */
  normalized: string;
  reason?: string;
}

/**
 * Validate an El Salvador NIT (Número de Identificación Tributaria).
 *
 * FORMAT-ONLY: 14 digits, commonly formatted `NNNN-NNNNNN-NNN-N`. Input is
 * accepted with or without hyphens/whitespace. This does NOT verify a check
 * digit (see README for why) — it only validates length/format and returns a
 * canonically hyphenated `normalized` value.
 */
export function validateNit(nit: unknown): NitResult {
  if (typeof nit !== "string") {
    return { valid: false, normalized: "", reason: "NIT must be a string" };
  }

  const digits = nit.replace(/[\s-]/g, "");

  if (!/^\d{14}$/.test(digits)) {
    return {
      valid: false,
      normalized: digits,
      reason:
        "Invalid format: expected 14 digits, commonly formatted NNNN-NNNNNN-NNN-N",
    };
  }

  const normalized = `${digits.slice(0, 4)}-${digits.slice(4, 10)}-${digits.slice(
    10,
    13,
  )}-${digits.slice(13)}`;

  return { valid: true, normalized };
}
