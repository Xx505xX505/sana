import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'build', 'create-sbom.mjs');

function run(packageDir, outputPath) {
  return spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, SANA_PACKAGE_DIR: packageDir, SANA_SBOM_OUTPUT: outputPath }
  });
}

test('creates a sorted CycloneDX inventory from packaged app and extension manifests', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sana-sbom-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const app = path.join(dir, 'resources', 'app');
  const extensions = path.join(app, 'extensions');
  fs.mkdirSync(path.join(extensions, 'z-extension'), { recursive: true });
  fs.mkdirSync(path.join(extensions, 'a-extension'), { recursive: true });
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'sana-runtime', version: '1.2.3', license: 'MIT' }));
  fs.writeFileSync(path.join(extensions, 'z-extension', 'package.json'), JSON.stringify({ name: 'zeta', version: '2.0.0', publisher: 'vendor-z' }));
  fs.writeFileSync(path.join(extensions, 'a-extension', 'package.json'), JSON.stringify({ name: 'alpha', version: '1.0.0' }));
  const output = path.join(dir, 'sbom.json');
  const result = run(dir, output);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const sbom = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.equal(sbom.bomFormat, 'CycloneDX');
  assert.equal(sbom.specVersion, '1.5');
  assert.deepEqual(sbom.components.map(item => item.name), ['alpha', 'sana-runtime', 'zeta']);
  assert.equal(sbom.components[1].licenses[0].license.id, 'MIT');
});

test('fails closed when a Copilot or Agents extension is present', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sana-sbom-forbidden-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const extension = path.join(dir, 'resources', 'app', 'extensions', 'vendor');
  fs.mkdirSync(extension, { recursive: true });
  fs.writeFileSync(path.join(extension, 'package.json'), JSON.stringify({ name: 'copilot-chat', version: '1.0.0' }));
  const output = path.join(dir, 'sbom.json');
  const result = run(dir, output);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Forbidden AI extension/);
  assert.equal(fs.existsSync(output), false);
});

test('rejects invalid package manifests and empty inventories', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sana-sbom-invalid-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'sbom.json');
  const empty = run(dir, output);
  assert.notEqual(empty.status, 0);
  assert.match(empty.stderr, /No package manifests/);
  const manifestDir = path.join(dir, 'resources', 'app');
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.writeFileSync(path.join(manifestDir, 'package.json'), '{broken');
  const invalid = run(dir, output);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /Could not parse packaged/);
});
