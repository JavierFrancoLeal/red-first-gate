---
name: red-first-gate
description: Enforce a deterministic 4IR Stage-0 Red-First Non-Vacuous Oracle Gate and Red-to-Green differential proof on AI-authored tests at zero LLM tokens before spawning synthesis kernels or merging changes.
---

# Red-First Gate (`@franco/red-first-gate`)

Use `red-first-gate` to eliminate vacuous AI-authored tests (`exit 0` on untouched baseline) and broken test harnesses (`SyntaxError`, `MODULE_NOT_FOUND`, `exit 127`) purely on CPU (`0 LLM tokens`) before running implementation synthesis or LLM code reviews.

## Stage-0 Workflow (Before Editing Production Code)

1. Write the executable test oracle (`<oracleRelPath>`) targeting the symbol/module under change.
2. Prove non-vacuity on the untouched baseline commit:
   ```bash
   npx --yes @franco/red-first-gate check-red \
     --repo . \
     --base HEAD \
     --oracle <oracleRelPath> \
     --cmd "node <oracleRelPath>" \
     --symbol <targetFunctionName>
   ```
   - `PASS_RED_FIRST`: Baseline failed on a real assertion -> safe to synthesize implementation.
   - `REJECT_VACUOUS_GREEN`: Test already passes on untouched baseline -> rewrite the oracle before touching production code.
   - `REJECT_BROKEN_HARNESS`: Test runner/import/syntax crashed before assertions -> fix harness first.

## Differential Red-to-Green Proof (Before Merge)

```bash
npx --yes @franco/red-first-gate red-to-green \
  --repo . \
  --base <baseCommit> \
  --head <candidateCommit> \
  --oracle <oracleRelPath> \
  --cmd "node <oracleRelPath>" \
  --symbol <targetFunctionName>
```
Requires `PASS_RED_FIRST` on `--base` AND `exit 0` (GREEN) on `--head` (or the live working tree when `--head` is omitted).
