import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const packageDir = path.resolve(process.env.SANA_PACKAGE_DIR || 'VSCode-win32-x64');
const outputPath = path.resolve(process.env.SANA_SBOM_OUTPUT || 'sana-sbom.cdx.json');
if (!fs.existsSync(packageDir) || !fs.statSync(packageDir).isDirectory()) {
  throw new Error(`SANA package directory does not exist: ${packageDir}`);
}

function readManifest(file, scope) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse packaged ${scope} manifest ${file}: ${error.message}`);
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid package manifest: ${file}`);
  }
  const name = typeof manifest.name === 'string' ? manifest.name.trim() : '';
  const version = typeof manifest.version === 'string' ? manifest.version.trim() : '';
  if (!name || !version) throw new Error(`Package manifest is missing name/version: ${file}`);
  return {
    type: 'library',
    'bom-ref': `pkg:npm/${encodeURIComponent(name).replaceAll('%40', '@')}@${encodeURIComponent(version)}`,
    name,
    version,
    scope,
    ...(typeof manifest.license === 'string' ? { licenses: [{ license: { id: manifest.license } }] } : {}),
    ...(typeof manifest.publisher === 'string' ? { publisher: { name: manifest.publisher } } : {}),
    properties: [{ name: 'sana:manifest-path', value: path.relative(packageDir, file).replaceAll(path.sep, '/') }]
  };
}

const extensionRoot = path.join(packageDir, 'resources', 'app', 'extensions');
const manifests = [];
const appManifest = path.join(packageDir, 'resources', 'app', 'package.json');
if (fs.existsSync(appManifest)) manifests.push(readManifest(appManifest, 'required'));
if (fs.existsSync(extensionRoot)) {
  const pending = [extensionRoot];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Symbolic link found in extension inventory: ${absolute}`);
      if (entry.isDirectory()) pending.push(absolute);
      else if (entry.isFile() && entry.name === 'package.json') {
        const component = readManifest(absolute, 'optional');
        const extensionId = component.name.toLowerCase();
        if (/(^|[.-])copilot(?:[.-]|$)|(^|[.-])agents?(?:[.-]|$)/.test(extensionId)) {
          throw new Error(`Forbidden AI extension found in SBOM: ${component.name}`);
        }
        manifests.push(component);
      }
    }
  }
}
const unique = new Map();
for (const component of manifests) {
  const key = `${component.name.toLowerCase()}@${component.version}`;
  if (unique.has(key)) {
    throw new Error(`Duplicate packaged component identity in SBOM: ${key}`);
  }
  unique.set(key, component);
}
const components = [...unique.values()].sort((a, b) =>
  a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en')
);
if (components.length === 0) throw new Error('No package manifests were found; refusing to create an empty SBOM.');

const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    tools: [{ vendor: 'SANA', name: 'SANA SBOM generator', version: '1.0.0' }],
    component: { type: 'application', 'bom-ref': 'sana-ide', name: 'SANA IDE', version: process.env.SANA_PRODUCT_VERSION || 'engineering-build' }
  },
  components
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
console.log(`Created CycloneDX 1.5 SBOM with ${components.length} packaged components.`);
