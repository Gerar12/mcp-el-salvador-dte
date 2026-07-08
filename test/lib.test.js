// Unit tests for the pure domain logic.
// Run after `npm run build` (imports the compiled ESM from ../build/lib.js).
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  IVA_RATE,
  calculateIva,
  validateDui,
  validateNit,
  DTE_TYPES,
} from "../build/lib.js";

test("IVA_RATE is 13%", () => {
  assert.equal(IVA_RATE, 0.13);
});

test("calculate_iva: adds IVA on top by default", () => {
  assert.deepEqual(calculateIva(100), { subtotal: 100, iva: 13, total: 113 });
  assert.deepEqual(calculateIva(100, false), {
    subtotal: 100,
    iva: 13,
    total: 113,
  });
});

test("calculate_iva: breaks out IVA when included", () => {
  assert.deepEqual(calculateIva(113, true), {
    subtotal: 100,
    iva: 13,
    total: 113,
  });
});

test("calculate_iva: rounds to 2 decimals and keeps subtotal + iva === total", () => {
  const r = calculateIva(99.99);
  assert.equal(r.subtotal, 99.99);
  assert.equal(r.iva, 13.0);
  assert.equal(r.total, 112.99);
  assert.equal(r.subtotal + r.iva, r.total);

  const r2 = calculateIva(56.5, true);
  assert.equal(r2.subtotal + r2.iva, r2.total);
  assert.equal(r2.total, 56.5);
});

test("calculate_iva: rejects non-finite amounts", () => {
  assert.throws(() => calculateIva(Number.NaN));
  assert.throws(() => calculateIva(Infinity));
});

test("list_dte_types: exactly the 11 official types in order", () => {
  assert.equal(DTE_TYPES.length, 11);
  assert.deepEqual(
    DTE_TYPES.map((t) => t.code),
    ["01", "03", "04", "05", "06", "07", "08", "09", "11", "14", "15"],
  );
  assert.equal(DTE_TYPES[0].name, "Factura (Consumidor Final)");
  assert.equal(DTE_TYPES[1].name, "Comprobante de Crédito Fiscal (CCF)");
  assert.equal(DTE_TYPES[10].name, "Comprobante de Donación");
});

test("validate_dui: accepts known-valid DUIs (check digit verified)", () => {
  assert.deepEqual(validateDui("01234567-8"), { valid: true });
  assert.deepEqual(validateDui("00016297-5"), { valid: true });
  // Surrounding whitespace is tolerated.
  assert.deepEqual(validateDui("  01234567-8  "), { valid: true });
});

test("validate_dui: rejects bad check digit", () => {
  const r = validateDui("01234567-9");
  assert.equal(r.valid, false);
  assert.match(r.reason, /check digit/i);
});

test("validate_dui: rejects bad format", () => {
  assert.equal(validateDui("1234567-8").valid, false); // 7 base digits
  assert.equal(validateDui("012345678").valid, false); // no hyphen
  assert.equal(validateDui("01234567-89").valid, false); // 2 check digits
  assert.equal(validateDui("").valid, false);
  assert.equal(validateDui(12345678).valid, false); // not a string
});

test("validate_nit: accepts 14 digits with or without hyphens and normalizes", () => {
  assert.deepEqual(validateNit("0614-123456-001-2"), {
    valid: true,
    normalized: "0614-123456-001-2",
  });
  assert.deepEqual(validateNit("06141234560012"), {
    valid: true,
    normalized: "0614-123456-001-2",
  });
});

test("validate_nit: rejects wrong length", () => {
  assert.equal(validateNit("0614-123456-001").valid, false); // 13 digits
  assert.equal(validateNit("061412345600123").valid, false); // 15 digits
  assert.equal(validateNit("abc").valid, false);
  assert.equal(validateNit(123).valid, false); // not a string
});
