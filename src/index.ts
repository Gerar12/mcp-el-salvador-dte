#!/usr/bin/env node
/**
 * mcp-el-salvador-dte
 *
 * A Model Context Protocol (MCP) server exposing El Salvador electronic
 * invoicing (DTE) and fiscal helper tools over stdio.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { DTE_TYPES, calculateIva, validateDui, validateNit } from "./lib.js";

const server = new McpServer({
  name: "mcp-el-salvador-dte",
  version: "0.1.0",
});

/** Wrap a plain object as an MCP text-content tool result (pretty JSON). */
function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

server.registerTool(
  "calculate_iva",
  {
    title: "Calculate IVA (El Salvador, 13%)",
    description:
      "Compute El Salvador IVA (13%). If includesIva is false (the default), amount is treated as the net subtotal and IVA is added on top. If includesIva is true, amount already includes IVA and it is broken out. Returns { subtotal, iva, total } rounded to 2 decimals.",
    inputSchema: {
      amount: z.number().describe("Monetary amount."),
      includesIva: z
        .boolean()
        .optional()
        .describe(
          "Whether amount already includes the 13% IVA. Defaults to false.",
        ),
    },
  },
  async ({ amount, includesIva }) =>
    jsonResult(calculateIva(amount, includesIva ?? false)),
);

server.registerTool(
  "list_dte_types",
  {
    title: "List El Salvador DTE document types",
    description:
      "Return the 11 official El Salvador electronic tax document (DTE) types, each with its two-digit code and Spanish name.",
    inputSchema: {},
  },
  async () => jsonResult({ types: DTE_TYPES }),
);

server.registerTool(
  "validate_dui",
  {
    title: "Validate Salvadoran DUI",
    description:
      "Validate a Salvadoran DUI (Documento Único de Identidad). Checks the format (8 digits, hyphen, 1 check digit — e.g. 01234567-8) and the official modulo-10 check digit. Returns { valid, reason? }.",
    inputSchema: {
      dui: z.string().describe('DUI to validate, e.g. "01234567-8".'),
    },
  },
  async ({ dui }) => jsonResult(validateDui(dui)),
);

server.registerTool(
  "validate_nit",
  {
    title: "Validate El Salvador NIT (format)",
    description:
      "Validate an El Salvador NIT (Número de Identificación Tributaria). Format-only: 14 digits, commonly formatted NNNN-NNNNNN-NNN-N. Accepts input with or without hyphens. Returns { valid, normalized, reason? }.",
    inputSchema: {
      nit: z.string().describe('NIT to validate, e.g. "0614-123456-001-2".'),
    },
  },
  async ({ nit }) => jsonResult(validateNit(nit)),
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // IMPORTANT: stdout carries the JSON-RPC stream, so all logging goes to stderr.
  console.error("mcp-el-salvador-dte running on stdio");
}

main().catch((error) => {
  console.error("Fatal error starting mcp-el-salvador-dte:", error);
  process.exit(1);
});
