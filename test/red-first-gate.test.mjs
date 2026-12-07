import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  verifyOracleBindings,
  classifyBaselineRun,
  resolveCommitSha,
  evaluateRedFirst,
  evaluateRedToGreen,
} from "../src/core.mjs";

const NODE = process.execPath;

function createTempGitRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rfg-repo-"));
  execFileSync("git", ["-C", dir, "init", "-b", "main"], { stdio: "pipe" });
  execFileSync("git", ["-C", dir, "config", "user.email", "test@example.com"], { stdio: "pipe" });
  execFileSync("git", ["-C", dir, "config", "user.name", "Test"], { stdio: "pipe" });
  fs.writeFileSync(
    path.join(dir, "math.mjs"),
    "export function clampMin(x, min) { return Math.max(min, x); }\n",
    "utf8",
  );
  execFileSync("git", ["-C", dir, "add", "math.mjs"], { stdio: "pipe" });
  execFileSync("git", ["-C", dir, "commit", "-m", "baseline with NaN bug"], { stdio: "pipe" });
  return dir;
}

test("1. verifyOracleBindings rejects empty, tautological, and unbound oracles", () => {
  assert.equal(verifyOracleBindings("// just comments\n").verdict, "REJECT_EMPTY_ORACLE");
  assert.equal(verifyOracleBindings("assert.ok(true);\n").verdict, "REJECT_NO_ASSERTIONS");
  assert.equal(
    verifyOracleBindings("import assert from 'node:assert'; assert.equal(1, 2);", {
      targetSymbols: ["clampMin"],
    }).verdict,
    "REJECT_MISSING_TARGET_SYMBOL",
  );
  assert.equal(
    verifyOracleBindings("import { clampMin } from './math.mjs'; assert.equal(clampMin(NaN, 40), 40);", {
      targetSymbols: ["clampMin"],
      targetModuleHint: "./math.mjs",
    }).verdict,
    "PASS_BINDINGS",
  );
});

test("2. classifyBaselineRun distinguishes vacuous green, broken harness, and genuine RED", () => {
  assert.equal(classifyBaselineRun({ status: 0, stdout: "ok" }).verdict, "REJECT_VACUOUS_GREEN");
  assert.equal(
    classifyBaselineRun({ status: 1, stderr: "SyntaxError: Unexpected token" }).verdict,
    "REJECT_BROKEN_HARNESS",
  );
  assert.equal(classifyBaselineRun({ status: 127, stderr: "command not found" }).verdict, "REJECT_BROKEN_HARNESS");
  assert.equal(
    classifyBaselineRun({ status: 1, stderr: "AssertionError [ERR_ASSERTION]: NaN !== 40" }).verdict,
    "PASS_RED_FIRST",
  );
});

test("3. End-to-end Git worktree: blocks vacuous oracle, passes Red-First, and verifies Red-to-Green", () => {
  const repo = createTempGitRepo();
  try {
    // A) Vacuous test (clampMin(50, 40) === 50 already passes on buggy baseline!) -> REJECT_VACUOUS_GREEN
    fs.writeFileSync(
      path.join(repo, "oracle.mjs"),
      "import assert from 'node:assert/strict';\nimport { clampMin } from './math.mjs';\nassert.equal(clampMin(50, 40), 50);\n",
      "utf8",
    );
    const vacuous = evaluateRedFirst({
      repoRoot: repo,
      baseRef: "HEAD",
      oraclePath: "oracle.mjs",
      oracleCmd: `"${NODE}" oracle.mjs`,
      targetSymbols: ["clampMin"],
    });
    assert.equal(vacuous.ok, false);
    assert.equal(vacuous.verdict, "REJECT_VACUOUS_GREEN");

    // B) Real non-vacuous test (clampMin(NaN, 40) === 40 fails RED on baseline!) -> PASS_RED_FIRST
    fs.writeFileSync(
      path.join(repo, "oracle.mjs"),
      "import assert from 'node:assert/strict';\nimport { clampMin } from './math.mjs';\nassert.equal(clampMin(NaN, 40), 40);\n",
      "utf8",
    );
    const redFirst = evaluateRedFirst({
      repoRoot: repo,
      baseRef: "HEAD",
      oraclePath: "oracle.mjs",
      oracleCmd: `"${NODE}" oracle.mjs`,
      targetSymbols: ["clampMin"],
    });
    assert.equal(redFirst.ok, true);
    assert.equal(redFirst.verdict, "PASS_RED_FIRST");

    // C) Before fixing math.mjs, Red-to-Green must reject as REJECT_HEAD_STILL_RED
    const stillRed = evaluateRedToGreen({
      repoRoot: repo,
      baseRef: "HEAD",
      oraclePath: "oracle.mjs",
      oracleCmd: `"${NODE}" oracle.mjs`,
      targetSymbols: ["clampMin"],
    });
    assert.equal(stillRed.ok, false);
    assert.equal(stillRed.verdict, "REJECT_HEAD_STILL_RED");

    // D) Fix math.mjs -> Red-to-Green proves RED on HEAD and GREEN on working tree!
    fs.writeFileSync(
      path.join(repo, "math.mjs"),
      "export function clampMin(x, min) { return Number.isFinite(x) && x >= min ? x : min; }\n",
      "utf8",
    );
    const r2g = evaluateRedToGreen({
      repoRoot: repo,
      baseRef: "HEAD",
      oraclePath: "oracle.mjs",
      oracleCmd: `"${NODE}" oracle.mjs`,
      targetSymbols: ["clampMin"],
    });
    assert.equal(r2g.ok, true);
    assert.equal(r2g.verdict, "PASS_RED_TO_GREEN");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("4. Security hardening: blocks git option injection, missing refs, status:null spawn errors, ENOENT assertion false-positives, and symlink escapes", () => {
  const repo = createTempGitRepo();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "rfg-outside-"));
  try {
    // 1. Option injection (`--force`, `--upload-pack=...`) & non-existent `HEAD~99` return structured verdicts (never throw)
    assert.equal(resolveCommitSha(repo, "--upload-pack=/tmp/evil").verdict, "REJECT_INVALID_REF");
    assert.equal(resolveCommitSha(repo, "-f").verdict, "REJECT_INVALID_REF");
    assert.equal(resolveCommitSha(repo, "HEAD~99").verdict, "REJECT_INVALID_REF");

    // 2. Spawn failure (`status: null`) must NEVER fall through to PASS_RED_FIRST
    assert.equal(classifyBaselineRun({ status: null, spawnError: "EACCES" }).verdict, "REJECT_BROKEN_HARNESS");

    // 3. Target code throwing an error containing `ENOENT` inside an assertion must count as genuine RED, NOT broken harness
    assert.equal(
      classifyBaselineRun({ status: 1, stderr: "AssertionError: Unexpected ENOENT when reading cache" }).verdict,
      "PASS_RED_FIRST",
    );

    // 4. Symlink ancestor inside git tree must NOT allow oracle write to escape worktree
    fs.symlinkSync(outside, path.join(repo, "linked-dir"), "dir");
    execFileSync("git", ["-C", repo, "add", "linked-dir"], { stdio: "pipe" });
    execFileSync("git", ["-C", repo, "commit", "-m", "add symlink"], { stdio: "pipe" });

    fs.mkdirSync(path.join(outside, "sub"), { recursive: true });
    const escapeTarget = path.join(repo, "linked-dir", "pwn.mjs");
    fs.writeFileSync(
      escapeTarget,
      "import assert from 'node:assert/strict'; import { clampMin } from '../math.mjs'; assert.equal(clampMin(NaN, 40), 40);\n",
      "utf8",
    );
    const symRes = evaluateRedFirst({
      repoRoot: repo,
      baseRef: "HEAD",
      oraclePath: "linked-dir/pwn.mjs",
      oracleCmd: `"${NODE}" linked-dir/pwn.mjs`,
      targetSymbols: ["clampMin"],
    });
    assert.equal(symRes.ok, false);
    assert.equal(symRes.verdict, "REJECT_UNSAFE_WORKTREE");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("Sandbox EPERM / infra errors MUST NEVER earn false PASS_RED_FIRST", () => {
  const epermRun = classifyBaselineRun({
    status: 1,
    stderr: "Error: listen EPERM: operation not permitted 127.0.0.1\n  code: 'EPERM',\n  syscall: 'listen'",
  });
  assert.equal(epermRun.ok, false);
  assert.equal(epermRun.verdict, "REJECT_BROKEN_HARNESS");
  assert.match(epermRun.reason, /SANDBOX_INFRA_ERROR/);

  const realAssertion = classifyBaselineRun({
    status: 1,
    stderr: "AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\nfalse !== true",
  });
  assert.equal(realAssertion.ok, true);
  assert.equal(realAssertion.verdict, "PASS_RED_FIRST");
});
