#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const deps = Object.keys(pkg.dependencies ?? {});
if (deps.length !== 1 || deps[0] !== '@anthropic-ai/sdk') {
  errors.push(`package.json runtime dependencies must be strictly ["@anthropic-ai/sdk"], got: ${JSON.stringify(deps)}`);
}

const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8');
for (const marker of ['<!-- marketplace-readme:remove-start -->', '<!-- marketplace-readme:remove-end -->']) {
  if (!readme.includes(marker)) {
    errors.push(`README.md must preserve marketplace strip marker: ${marker}`);
  }
}

const linkRe = /!?\[[^\]]*\]\(([^)\s]+)\)/g;
for (const rel of ['README.md', 'README.zh.md', 'CLAUDE.md']) {
  const abs = resolve(ROOT, rel);
  const text = readFileSync(abs, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(linkRe)) {
    const target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const filePart = target.split('#')[0];
    if (!filePart) continue;
    if (!existsSync(resolve(dirname(abs), filePart))) {
      errors.push(`${rel}: broken relative link -> ${target}`);
    }
  }
}

if (errors.length > 0) {
  console.error('check-docs failed:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log('check-docs OK');
