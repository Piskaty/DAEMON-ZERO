#!/usr/bin/env node
/**
 * Ratchet for `noUncheckedIndexedAccess`.
 *
 * The codebase is not yet clean under the flag, so enabling it in tsconfig
 * would break every build. This check instead compares the current error count
 * against a checked-in baseline and fails only when the count grows, preventing
 * regressions while the baseline is lowered file by file.
 *
 * Usage:
 *   node scripts/check-strict-index.mjs          # verify against baseline
 *   node scripts/check-strict-index.mjs --update # record the current count
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const baselineUrl = new URL('tsconfig.strict-index.baseline.json', root);
const baseline = JSON.parse(readFileSync(baselineUrl, 'utf8'));

let output = '';
let tscExitCode = 0;
try {
  output = execFileSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '--noEmit', '--noUncheckedIndexedAccess'],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
} catch (error) {
  tscExitCode = typeof error.status === 'number' ? error.status : 1;
  output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
  // Spawn failure (e.g. missing node_modules) has a code but no exit status.
  if (error.code && typeof error.status !== 'number') {
    console.error(`Failed to run tsc (${error.code}). Is node_modules installed?`);
    process.exit(1);
  }
}

const errors = output
  .split('\n')
  .filter((line) => /^src[\\/].*error TS\d+/.test(line));
const count = errors.length;

// A non-zero exit with no parsed errors means the compiler failed (bad config,
// missing dependency). Never let that masquerade as "0 errors".
if (tscExitCode !== 0 && count === 0) {
  console.error(`tsc exited with code ${tscExitCode} but reported no TS errors:`);
  console.error(output.trim() || '(no output)');
  process.exit(1);
}

if (process.argv.includes('--update')) {
  const next = { ...baseline, count, updatedAt: new Date().toISOString().slice(0, 10) };
  writeFileSync(baselineUrl, JSON.stringify(next, null, 2) + '\n');
  console.log(`Strict-index baseline updated: ${count} error(s).`);
  process.exit(0);
}

if (count > baseline.count) {
  console.error(`Strict-index check regressed: ${count} error(s), baseline is ${baseline.count}.`);
  console.error('Fix the new errors (or, if intentional, run with --update).');
  process.exit(1);
}

if (count < baseline.count) {
  console.log(
    `Strict-index check improved: ${count} error(s), baseline is ${baseline.count}. ` +
      'Run with --update to lock in the improvement.',
  );
  process.exit(0);
}

console.log(`Strict-index check OK: ${count} error(s), matching the baseline.`);
