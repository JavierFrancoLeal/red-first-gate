#!/usr/bin/env node
/**
 * @franco/red-first-gate — Stdio JSON-RPC 2.0 MCP Server
 */
import { createInterface } from "node:readline";
import { evaluateRedFirst, evaluateRedToGreen } from "./core.mjs";

const TOOLS = [
  {
    name: "red_first_check",
    description:
      "Stage-0 4IR Gate: Mechanically proves an oracle test file binds to the target symbol/module and fails RED on the untouched baseline git ref (rejects vacuous green tests and broken test harnesses in milliseconds at 0 LLM tokens).",
    inputSchema: {
      type: "object",
      properties: {
        repoRoot: { type: "string" },
        baseRef: { type: "string", description: "Baseline git ref (default: HEAD)" },
        oraclePath: { type: "string", description: "Oracle test path relative to repoRoot" },
        oracleCmd: { type: "string", description: "Command to execute the oracle inside the worktree" },
        targetSymbols: { type: "array", items: { type: "string" } },
        targetModuleHint: { type: "string" },
      },
      required: ["repoRoot", "oraclePath", "oracleCmd"],
    },
  },
  {
    name: "red_to_green_verify",
    description:
      "Differential 4IR Gate: Mechanically proves the exact same oracle fails RED on baseRef and passes GREEN (exit 0) on headRef or the current working tree.",
    inputSchema: {
      type: "object",
      properties: {
        repoRoot: { type: "string" },
        baseRef: { type: "string" },
        headRef: { type: "string" },
        oraclePath: { type: "string" },
        oracleCmd: { type: "string" },
        targetSymbols: { type: "array", items: { type: "string" } },
        targetModuleHint: { type: "string" },
      },
      required: ["repoRoot", "baseRef", "oraclePath", "oracleCmd"],
    },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (!req || typeof req !== "object") return;
  const { id, method, params } = req;

  if (method === "initialize") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "red-first-gate", version: "1.0.0" },
      },
    });
    return;
  }
  if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    return;
  }
  if (method === "tools/call") {
    const name = params?.name;
    const a = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};
    try {
      const out =
        name === "red_first_check"
          ? evaluateRedFirst(a)
          : name === "red_to_green_verify"
            ? evaluateRedToGreen(a)
            : { ok: false, verdict: "UNKNOWN_TOOL", reason: `Unknown tool: ${name}` };
      send({
        jsonrpc: "2.0",
        id,
        result: {
          isError: !out.ok,
          content: [{ type: "text", text: JSON.stringify(out, null, 2) }],
        },
      });
    } catch (err) {
      send({
        jsonrpc: "2.0",
        id,
        result: { isError: true, content: [{ type: "text", text: String(err?.message || err) }] },
      });
    }
  }
});
