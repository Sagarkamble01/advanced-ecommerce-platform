import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'coverage',
  'playwright-report',
  'test-results',
]);

const IGNORE_FILES = new Set(['.env.example', 'package-lock.json']);

const SECRET_PATTERNS = [
  { name: 'Stripe Live Secret Key', regex: /\bsk_live_[0-9a-zA-Z]{16,}\b/g },
  { name: 'Stripe Live Restricted Key', regex: /\brk_live_[0-9a-zA-Z]{16,}\b/g },
  { name: 'Stripe Webhook Secret (non-placeholder)', regex: /\bwhsec_(?!replace)[0-9a-zA-Z]{16,}\b/g },
  { name: 'Private Key Header', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'MongoDB URI with real credentials', regex: /mongodb(?:\+srv)?:\/\/[^/\s:@]+:[^/\s@]+@/g },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (IGNORE_FILES.has(entry.name) || entry.name.startsWith('.env')) continue;
    if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|yml|yaml|md|env)$/i.test(entry.name)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');
    for (const pattern of SECRET_PATTERNS) {
      pattern.regex.lastIndex = 0;
      if (pattern.regex.test(content)) {
        findings.push({
          file: path.relative(ROOT, fullPath),
          rule: pattern.name,
        });
      }
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error('Potential secret leakage detected:');
  for (const f of findings) {
    console.error(` - [${f.rule}] ${f.file}`);
  }
  process.exit(1);
}

console.log('Secret scan passed: 0 findings.');
