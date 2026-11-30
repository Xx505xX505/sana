import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const packageDir = path.resolve(process.env.SANA_PACKAGE_DIR || 'VSCode-win32-x64');
const outputPath = path.resolve(process.env.SANA_PROVENANCE_OUTPUT || 'sana-provenance.json');
const upstreamSha = process.env.SANA_UPSTREAM_SHA || '';
const sanaSha = process.env.SANA_COMMIT_SHA || '';
const workflowRunId = process.env.GITHUB_RUN_ID || null;

function requireSha(value, label) {
  if (!/^[a-f0-9]{40}$/i.test(value)) {
    throw new Error(`A valid 40-character ${label} is required to create build provenance.`);
  }
  return value.toLowerCase();
}

if (!fs.existsSync(packageDir) || !fs.statSync(packageDir).isDirectory()) {
  throw new Error(`SANA package directory does not exist: ${packageDir}`);
}
const upstreamCommit = requireSha(upstreamSha, 'upstream commit SHA');
const sanaCommit = requireSha(sanaSha, 'SANA commit SHA');

function walk(directory, prefix = '') {
  const entries = fs.readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      throw new Error(`Symbolic links are not allowed in the packaged build: ${relative}`);
    }
    if (entry.isDirectory()) files.push(...walk(absolute, relative));
    else if (entry.isFile()) {
      const sha256 = createHash('sha256').update(fs.readFileSync(absolute)).digest('hex');
      files.push({ path: relative.replaceAll(path.sep, '/'), sha256 });
    } else {
      throw new Error(`Unsupported filesystem entry in package: ${relative}`);
    }
  }
  return files;
}

const files = walk(packageDir);
if (files.length === 0) throw new Error('SANA package is empty; refusing to create provenance.');
files.sort((a, b) => a.path.localeCompare(b.path, 'en'));
const packageHash = createHash('sha256');
for (const file of files) {
  packageHash.update(file.path, 'utf8');
  packageHash.update('\0');
  packageHash.update(file.sha256, 'ascii');
  packageHash.update('\n');
}

const provenance = {
  schemaVersion: 1,
  product: 'SANA IDE',
  platform: 'windows-x64',
  source: {
    repository: 'https://github.com/microsoft/vscode',
    commit: upstreamCommit
  },
  distribution: {
    repository: 'https://github.com/Xx505xX505/sana',
    commit: sanaCommit
  },
  workflow: workflowRunId ? { runId: workflowRunId } : null,
  package: {
    algorithm: 'sha256',
    digest: packageHash.digest('hex'),
    fileCount: files.length,
    files
  }
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
console.log(`Created SANA build provenance for ${files.length} files.`);
console.log(`Package SHA-256: ${provenance.package.digest}`);
