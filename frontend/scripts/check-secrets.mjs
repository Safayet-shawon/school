/**
 * Fails if a file in git looks like it holds a real key, or is a settings file that must stay on
 * one computer. It knows the forms of common keys and nothing else, so it stands beside the secret
 * scanning of GitHub and not in place of it. The value itself is never printed.
 *
 *   node scripts/check-secrets.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const forms = {
  'a private key': /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/,
  'an AWS key': /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  'a GitHub token': /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/,
  'a Slack token': /\bxox[abeoprs]-[A-Za-z0-9-]{20,}/,
  'a Google key': /\bAIza[0-9A-Za-z_-]{35}\b/,
  'a payment key': /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}/,
  'an AI service key': /\bsk-(?:ant|proj)-[A-Za-z0-9_-]{20,}/,
  'a signed token': /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}/,
  'an address with a password':
    /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?):\/\/[^\s:/@]+:[^\s@/]{6,}@/,
};
const keptApart =
  /(?:^|\/)(?:\.env(?!\.example$)[^/]*|[^/]+\.(?:pem|p12|pfx|key|jks)|id_(?:rsa|ed25519))$/;

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const files = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  },
)
  .split('\0')
  .filter(Boolean);

const problems = [];
for (const file of files) {
  if (keptApart.test(file)) problems.push(`${file}: this kind of file does not belong in git`);
  const path = join(root, file);
  const size = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
  if (size === 0 || size > 5 * 1024 * 1024) continue;
  const text = readFileSync(path, 'latin1');
  for (const [what, form] of Object.entries(forms)) {
    const found = form.exec(text);
    if (!found) continue;
    const line = text.slice(0, found.index).split('\n').length;
    problems.push(`${file}:${line}: looks like ${what}`);
  }
}
if (files.length === 0) problems.push('No files were found');

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.warn(`Checked ${files.length} files. Nothing looks like a key.`);
