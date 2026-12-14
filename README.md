# Red-First Gate (`@franco/red-first-gate`)

[![CI](https://github.com/JavierFrancoLeal/red-first-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/JavierFrancoLeal/red-first-gate/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)

**4IR Deterministic Stage-0 Non-Vacuous Oracle Gate & Red-to-Green Differential Verifier for AI Synthesis Pipelines.**  
*By [Javier Franco](https://github.com/JavierFrancoLeal) · `v1.0.0` · Zero External Dependencies · CLI + Stdio MCP + Antigravity Plugin · Apache-2.0*

> **Stop paying a frontier LLM "inspector" at the end to discover your AI test writer generated a vacuous test.** `red-first-gate` enforces **Stage 0 of a 4th-Industrial-Revolution (4IR) Compiler Pipeline** purely on CPU (`0 LLM tokens`), blocking synthesis kernels unless the test oracle mechanically binds to the target symbol and fails **RED** on the untouched baseline.

---

## Why 3rd-Revolution "Builders + Inspector" Fails on AI Swarms

When parallel AI workers receive prose instructions ("Worker A: implement feature; Worker B: write tests"), Worker B frequently writes assertions that **already pass on the untouched baseline** (e.g., testing fallback paths or ignoring mutated fields). Both workers report `100% PASS`, forcing an expensive frontier LLM audit to catch the vacuity minutes later.

`red-first-gate` replaces human-style post-hoc inspection with three deterministic CPU gates (`< 1s`, `$0.00`):

| Gate | Verdict | What It Proves Mechanically |
| :--- | :--- | :--- |
| **1. Binding Gate** | `PASS_BINDINGS` vs `REJECT_NO_ASSERTIONS` / `REJECT_MISSING_TARGET_SYMBOL` | Strips comments and tautologies (`assert.ok(true)`), proving the oracle references the target symbol/module and runs real assertions. |
| **2. Stage-0 Red Gate** | `PASS_RED_FIRST` vs `REJECT_VACUOUS_GREEN` / `REJECT_BROKEN_HARNESS` | Executes the oracle in an ephemeral detached Git worktree at `--base` (resolved to a 40-hex commit SHA). Rejects both vacuous `exit 0` passes and broken harnesses (`SyntaxError`, `MODULE_NOT_FOUND`, `exit 127`). |
| **3. Differential Gate** | `PASS_RED_TO_GREEN` vs `REJECT_HEAD_STILL_RED` | Proves the identical oracle transitions `RED` on `--base` -> `GREEN` (`exit 0`) on `--head` (or live working tree). |

---

## Support Matrix (Field-Verified Only)

| Environment | Verification Tier | Notes |
| :--- | :--- | :--- |
| **Google Antigravity (Gemini)** | **Battle-Tested in Daily Production** | Native plugin (`plugin.json`) + `MCP stdio` + CLI (`check-red` / `red-to-green`). |
| **OpenAI Codex CLI & DeepSeek Harness (DSH)** | **Battle-Tested in Daily Production** | Invoked in Stratum-0 pre-edit and pre-merge verification before cross-family audits. |
| **Node.js `>= 18` CLI & Git Worktrees** | **Battle-Tested in Daily Production** | Zero external dependencies; verified on macOS and GitHub Actions CI (`npm test` `5/5` PASS). |
| **Claude Code / Cursor (MCP)** | **Experimental / Untested in Live Production** | Standard stdio MCP server (`src/mcp-server.mjs`), not run daily by the maintainer. |

---

## Field Evidence (Real Bugs Caught & Measured Savings)

Verified against three real multi-agent commits in a production TypeScript/Expo repository (`0` LLM tokens):

| Real Commit Pair | Command Pattern | Verdict | CPU Time |
| :--- | :--- | :--- | :---: |
| **Parallel Swarm Original Test** (`67f4812` vs untouched `a07ebf5`) | `red-to-green --base a07ebf5 --head 67f4812 --oracle <file> --cmd <test>` | **`REJECT_VACUOUS_GREEN`** *(caught 203-line vacuous suite instantly)* | **`477 ms`** |
| **Hardened Non-Vacuous Oracle** (`a5e9103` vs untouched `a07ebf5`) | `red-to-green --base a07ebf5 --head a5e9103 --oracle <file> --cmd <test>` | **`PASS_RED_TO_GREEN`** (`RED exit 1 -> GREEN exit 0`) | **`1119 ms`** |
| **Inverted Dual-Brain Synthesis** (`edc100c` vs untouched `a5e9103`) | `red-to-green --base a5e9103 --head edc100c --oracle <file> --cmd <test>` | **`PASS_RED_TO_GREEN`** (`RED exit 1 -> GREEN exit 0`) | **`541 ms`** |

- **Hardening Catch (`315fe7f`):** Sandbox `EPERM` / permission errors during baseline execution are strictly classified as `REJECT_BROKEN_HARNESS` (never false-positive `PASS_RED_FIRST`), verified by `npm test` (`5/5` PASS).

---

## When to Use This Tool

- **Use `red-first-gate` standalone** when you want a fast (`0.5–1.2 s`, `0` LLM tokens) Stage-0 proof that AI-authored tests actually bind to the target symbol and fail on the untouched baseline before editing code.
- **Use [`agent-governor`](https://github.com/JavierFrancoLeal/agent-governor)** if you want `red-first-gate` unified with `casebook`, `forensic-contracts`, `governed-browser`, and the 3-brain coordinator (`agent-governor brain`).

---

## Quick Start (Zero Dependencies, Node `>= 18`)

```bash
git clone https://github.com/JavierFrancoLeal/red-first-gate.git
cd red-first-gate
npm test
```

### 1. Stage-0 Check (Before Spawning Synthesis Kernels)
```bash
node src/cli.mjs check-red \
  --repo /path/to/repo \
  --base HEAD \
  --oracle scripts/verify-feature.mjs \
  --cmd "node scripts/verify-feature.mjs" \
  --symbol myTargetFunction
```

### 2. Differential Red-to-Green Proof (Before Merge)
```bash
node src/cli.mjs red-to-green \
  --repo /path/to/repo \
  --base a5e9103 \
  --head edc100c \
  --oracle scripts/verify-fingerspell.mjs \
  --cmd "node scripts/verify-fingerspell.mjs" \
  --symbol fingerspellWord
```

### 3. Use as a Stdio MCP Server (Claude Code / Cursor / Antigravity / Codex)
```json
{
  "mcpServers": {
    "red-first-gate": {
      "command": "node",
      "args": ["/path/to/red-first-gate/src/mcp-server.mjs"]
    }
  }
}
```

### 4. Install as a Google Antigravity Plugin
```bash
git clone https://github.com/JavierFrancoLeal/red-first-gate.git ~/.gemini/config/plugins/red-first-gate
agy plugin validate ~/.gemini/config/plugins/red-first-gate
```

---

## Security Guarantees

- **Git option-injection immunity:** rejects refs starting with `-` and resolves every ref to an immutable 40-hex commit SHA via `git rev-parse --verify` before checkout.
- **Symlink-escape immunity:** inspects every ancestor segment via `fs.lstatSync().isSymbolicLink()` + `fs.realpathSync()` boundary checks before writing oracle files into ephemeral worktrees.
- **Fail-closed spawn handling:** `status: null`, signals, timeouts, and shell `126`/`127` errors map strictly to `REJECT_BROKEN_HARNESS` (never false-positive `PASS_RED_FIRST`).

---

## Open-Source Agent Governance Suite

| Repository | Role | Status |
| :--- | :--- | :--- |
| **[`red-first-gate`](https://github.com/JavierFrancoLeal/red-first-gate)** | 4IR Stage-0 deterministic non-vacuous oracle gate & Red-to-Green differential verifier | **`v1.0.0` Live** |
| **[`dual-brain-guard`](https://github.com/JavierFrancoLeal/dual-brain-guard)** | Harness-agnostic mechanical Proposer != Verifier cross-model guard (`CLI + MCP + hooks`) | **`v1.2.0` Live** |
| **[`casebook`](https://github.com/JavierFrancoLeal/casebook)** | Bounded-entropy 4-tier constitutional memory, Open Symptoms Radar & 5-to-1 compaction oracle | **`v1.0.1` Live** |
| **[`forensic-contracts`](https://github.com/JavierFrancoLeal/forensic-contracts)** | 5-line `@forensic-contract` linter, `@blast-radius` cage enforcer & literal `sourcePin` verifier | **`v1.0.1` Live** |
| **[`governed-browser`](https://github.com/JavierFrancoLeal/governed-browser)** | Constitutional commit-click brake (`🛑 RED` on Send/Pay/Delete) & SHA-256 hash-chained audit trail | **`v1.0.1` Live** |
| **[`autonomy-ladder`](https://github.com/JavierFrancoLeal/autonomy-ladder)** | Evidence-based Traffic-Light autonomy grader (`🟢 / ⚑ / 🟡 / 🔴` & `A/B/C/D` trust scores) | **`v1.0.2` Live** |

---

## License

Apache License 2.0 — see [LICENSE](./LICENSE).
