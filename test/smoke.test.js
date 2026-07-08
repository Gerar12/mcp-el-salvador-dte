// Smoke test: spawn the built server over stdio, perform an MCP initialize
// handshake, list the tools, and call one tool. Proves the server boots and
// speaks JSON-RPC without crashing. Run after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVER = join(__dirname, "..", "build", "index.js");

/** Minimal newline-delimited-ish JSON-RPC client over a child's stdio. */
function startServer() {
  const child = spawn(process.execPath, [SERVER], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buffer = "";
  const pending = new Map();

  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let newline;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    }
  });

  function send(id, method, params) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`timeout waiting for ${method}`)),
        5000,
      );
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }

  function notify(method, params) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  return { child, send, notify };
}

test("server boots, handshakes, lists and calls tools over stdio", async () => {
  const { child, send, notify } = startServer();
  try {
    const init = await send(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "smoke-test", version: "0.0.0" },
    });
    assert.equal(init.result.serverInfo.name, "mcp-el-salvador-dte");

    notify("notifications/initialized", {});

    const list = await send(2, "tools/list", {});
    const names = list.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "calculate_iva",
      "list_dte_types",
      "validate_dui",
      "validate_nit",
    ]);

    const call = await send(3, "tools/call", {
      name: "calculate_iva",
      arguments: { amount: 100 },
    });
    const payload = JSON.parse(call.result.content[0].text);
    assert.deepEqual(payload, { subtotal: 100, iva: 13, total: 113 });
  } finally {
    child.kill();
  }
});
