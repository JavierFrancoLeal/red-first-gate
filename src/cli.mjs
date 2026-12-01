#!/usr/bin/env node
/**
 * @franco/red-first-gate — CLI Runner
 *
 * Commands:
 *   red-first-gate check-red --repo <dir> --base <ref> --oracle <relPath> --cmd "<shellCmd>" [--symbol <fn>] [--module <hint>]
 *   red-first-gate red-to-green --repo <dir> --base <ref> [--head <ref>] --oracle <relPath> --cmd "<shellCmd>" [--symbol <fn>] [--module <hint>]
 */
import path from "node:path";
import { evaluateRedFirst, evaluateRedToGreen } from "./core.mjs";

function parseArgs(argv) {
  const out = { mode: argv[0] || "", symbols: [] };
  for (let i = 1; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--repo" && argv[i + 1]) out.repoRoot = argv[++i];
    else if (a === "--base" && argv[i + 1]) out.baseRef = argv[++i];
    else if (a === "--head" && argv[i + 1]) out.headRef = argv[++i];
    else if (a === "--oracle" && argv[i + 1]) out.oraclePath = argv[++i];
    else if (a === "--cmd" && argv[i + 1]) out.oracleCmd = argv[++i];
    else if (a === "--symbol" && argv[i + 1]) out.symbols.push(argv[++i]);
    else if (a === "--module" && argv[i + 1]) out.moduleHint = argv[++i];
    else if (a === "--timeout-ms" && argv[i + 1]) out.timeoutMs = Number(argv[++i]);
    else if (a === "--json") out.json = true;
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !["check-red", "red-to-green"].includes(args.mode)) {
    console.log(
      [
        "Usage:",
        "  red-first-gate check-red --repo <dir> [--base HEAD] --oracle <relPath> --cmd '<cmd>' [--symbol <fn>] [--module <pathHint>] [--json]",
        "  red-first-gate red-to-green --repo <dir> --base <baseRef> [--head <headRef>] --oracle <relPath> --cmd '<cmd>' [--symbol <fn>] [--json]",
      ].join("\n"),
    );
    process.exit(args.help ? 0 : 2);
  }

  const repoRoot = args.repoRoot || process.cwd();
  if (!args.oraclePath || !args.oracleCmd) {
    console.error("Missing required flags: --oracle <relPath> and --cmd '<cmd>'");
    process.exit(2);
  }

  const res =
    args.mode === "check-red"
      ? evaluateRedFirst({
          repoRoot,
          baseRef: args.baseRef || "HEAD",
          oraclePath: args.oraclePath,
          oracleCmd: args.oracleCmd,
          targetSymbols: args.symbols,
          targetModuleHint: args.moduleHint || "",
          timeoutMs: args.timeoutMs || 30000,
        })
      : evaluateRedToGreen({
          repoRoot,
          baseRef: args.baseRef || "HEAD~1",
          headRef: args.headRef || null,
          oraclePath: args.oraclePath,
          oracleCmd: args.oracleCmd,
          targetSymbols: args.symbols,
          targetModuleHint: args.moduleHint || "",
          timeoutMs: args.timeoutMs || 30000,
        });

  if (args.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`[${res.verdict}] ${res.reason} (${res.durationMs ?? 0}ms)`);
    if (res.excerpt) console.log(`  Excerpt: ${res.excerpt.split("\n")[0]}`);
  }
  process.exit(res.ok ? 0 : 1);
}
