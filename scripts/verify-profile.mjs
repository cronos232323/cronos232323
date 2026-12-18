import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const documents = ['README.md'];

function collectMarkdown(directory) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) collectMarkdown(file);
    else if (file.endsWith('.md')) documents.push(file);
  }
}

collectMarkdown('docs');
collectMarkdown('modelos');
collectMarkdown('.github');

const errors = [];
let references = 0;

for (const file of documents) {
  const source = readFileSync(file, 'utf8');
  const targets = [
    ...source.matchAll(/\]\(([^\s)]+)\)/g),
    ...source.matchAll(/(?:href|src|srcset)=["']([^"']+)["']/gi),
  ];

  for (const match of targets) {
    const rawTarget = match[1];
    const candidates = rawTarget.startsWith('http') || rawTarget.startsWith('//')
      ? []
      : rawTarget.split(',').map((candidate) => candidate.trim().split(/\s+/)[0]);

    for (const candidate of candidates) {
      if (!candidate || /^(?:[a-z]+:|#|\/\/)/i.test(candidate)) continue;
      const localPath = decodeURIComponent(candidate.split(/[?#]/)[0]);
      const resolved = path.resolve(path.dirname(file), localPath);
      const relative = path.relative(root, resolved);
      if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        errors.push(file + ': referência sai do repositório: ' + candidate);
      } else if (!existsSync(resolved)) {
        errors.push(file + ': referência local ausente: ' + candidate);
      }
      references += 1;
    }
  }
}

function readPngDimensions(file) {
  const data = readFileSync(file);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!data.subarray(0, 8).equals(signature)) throw new Error(file + ': arquivo não é PNG');
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

for (const file of ['assets/banner-jr23-github.png', 'assets/jr23-logo-github.png']) {
  if (!existsSync(file)) {
    errors.push('Recurso visual ausente: ' + file);
    continue;
  }
  try {
    const actual = readPngDimensions(file);
    const expected = file.includes('banner-') ? { width: 1200, height: 400 } : { width: 512, height: 512 };
    if (actual.width !== expected.width || actual.height !== expected.height) {
      errors.push(file + ': dimensões ' + actual.width + 'x' + actual.height + '; esperado ' + expected.width + 'x' + expected.height);
    }
  } catch (error) {
    errors.push(error.message);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(documents.length + ' documentos, ' + references + ' referências locais e identidade visual JR23 conferidos.');
}
