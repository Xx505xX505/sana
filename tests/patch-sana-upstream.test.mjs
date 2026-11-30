import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const patchScript = path.join(root, 'build', 'patch-sana-upstream.mjs');

function writeFixture(dir, relativePath, source) {
  const target = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
}

test('SANA upstream patch removes Copilot onboarding, Agents launch, and managed-settings wiring', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sana-engine-patch-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  writeFixture(dir, 'src/vs/code/electron-main/app.ts', [
    "import { ONBOARDING_TRYOUT_CHANNEL } from '../../platform/onboarding/common/onboardingTryoutHandoff.js';",
    "import { OnboardingTryoutHandoff } from '../../platform/onboarding/electron-main/onboardingTryoutHandoff.js';",
    "import { INativeManagedSettingsService, IFileManagedSettingsService } from '../../platform/policy/common/copilotManagedSettings.js';",
    "import { NativeManagedSettingsChannel } from '../../platform/policy/common/nativeManagedSettingsIpc.js';",
    "import { FileManagedSettingsChannel } from '../../platform/policy/common/fileManagedSettingsIpc.js';",
    "\t\tconst nativeManagedSettingsChannel = disposables.add(new NativeManagedSettingsChannel(accessor.get(INativeManagedSettingsService)));",
    "\t\tmainProcessElectronServer.registerChannel('nativeManagedSettings', nativeManagedSettingsChannel);",
    "",
    "\t\tconst fileManagedSettingsChannel = disposables.add(new FileManagedSettingsChannel(accessor.get(IFileManagedSettingsService)));",
    "\t\tmainProcessElectronServer.registerChannel('fileManagedSettings', fileManagedSettingsChannel);",
    "",
    "\t\tconst tryoutHandoff = disposables.add(accessor.get(IInstantiationService).createInstance(OnboardingTryoutHandoff));",
    "\t\tmainProcessElectronServer.registerChannel(ONBOARDING_TRYOUT_CHANNEL, ProxyChannel.fromService(tryoutHandoff, disposables));",
    "",
    "\t\t// Handle agents window first based on context",
    "\t\tif (args['agents']) {",
    "\t\t\treturn windowsMainService.openAgentsWindow({",
    "\t\t\t\tcontext,",
    "\t\t\t\tcli: args,",
    "\t\t\t\tinitialStartup: true",
    "\t\t\t});",
    "\t\t}",
    "",
    "\t\t\tconst agentsWindowProtocolUrlIndex = initialProtocolUrls.urls.findIndex(protocolUrl =>",
    "\t\t\t\tparseExternalOpenSessionLinkUri(protocolUrl.uri, this.productService.urlProtocol)",
    "\t\t\t\t|| parseExternalAgentsWindowNewSessionLinkUri(protocolUrl.uri, this.productService.urlProtocol));",
    "\t\t\tif (agentsWindowProtocolUrlIndex >= 0) {",
    "\t\t\t\tconst [agentsWindowProtocolUrl] = initialProtocolUrls.urls.splice(agentsWindowProtocolUrlIndex, 1);",
    "\t\t\t\tconst agentSessionLink = parseExternalOpenSessionLinkUri(agentsWindowProtocolUrl.uri, this.productService.urlProtocol);",
    "\t\t\t\tconst newSessionLink = parseExternalAgentsWindowNewSessionLinkUri(agentsWindowProtocolUrl.uri, this.productService.urlProtocol);",
    "\t\t\t\treturn windowsMainService.openAgentsWindow({",
    "\t\t\t\t\tcontext: OpenContext.LINK,",
    "\t\t\t\t\tcli: args,",
    "\t\t\t\t\tinitialStartup: true,",
    "\t\t\t\t}, newSessionLink?.workspaceUri, agentSessionLink, AgentsWindowOpenSource.Link, false, newSessionLink?.draft);",
    "\t\t\t}",
    "",
    "\t\tconst agentSessionLink = parseExternalOpenSessionLinkUri(uri, this.productService.urlProtocol);",
    "\t\tif (agentSessionLink) {",
    "\t\t\tconst windows = await windowsMainService.openAgentsWindow({",
    "\t\t\t\tcontext: OpenContext.LINK,",
    "\t\t\t\tcli: { ...this.environmentMainService.args },",
    "\t\t\t}, undefined, agentSessionLink, AgentsWindowOpenSource.Link);",
    "\t\t\treturn windows.length > 0;",
    "\t\t}",
    "",
    "\t\tconst newSessionLink = parseExternalAgentsWindowNewSessionLinkUri(uri, this.productService.urlProtocol);",
    "\t\tif (newSessionLink) {",
    "\t\t\tconst windows = await windowsMainService.openAgentsWindow({",
    "\t\t\t\tcontext: OpenContext.LINK,",
    "\t\t\t\tcli: { ...this.environmentMainService.args },",
    "\t\t\t}, newSessionLink.workspaceUri, undefined, AgentsWindowOpenSource.Link, false, newSessionLink.draft);",
    "\t\t\treturn windows.length > 0;",
    "\t\t}",
    "",
    ""
  ].join('\n'));

  writeFixture(dir, 'src/vs/code/electron-main/main.ts', [
    "import { GITHUB_COPILOT_MACOS_BUNDLE_ID, GITHUB_COPILOT_WIN32_POLICY_NAME, GITHUB_COPILOT_WIN32_REGISTRY_PATH, INativeManagedSettingsService, IFileManagedSettingsService, MANAGED_SETTINGS_FILE_NAME, MANAGED_SETTINGS_LINUX_FILE_PATH, MANAGED_SETTINGS_MACOS_FILE_PATH, MANAGED_SETTINGS_WINDOWS_DIR, NullNativeManagedSettingsService, NullFileManagedSettingsService } from '../../platform/policy/common/copilotManagedSettings.js';",
    "import { FileManagedSettingsService } from '../../platform/policy/common/fileManagedSettingsService.js';",
    "import { NativeManagedSettingsService } from '../../platform/policy/node/nativeManagedSettingsService.js';",
    "\t\tlet nativeManagedSettingsService: NativeManagedSettingsService | undefined;",
    "\t\tif (isWindows) {",
    "\t\t\tnativeManagedSettingsService = disposables.add(new NativeManagedSettingsService(logService, GITHUB_COPILOT_WIN32_POLICY_NAME, { registryPath: GITHUB_COPILOT_WIN32_REGISTRY_PATH }));",
    "\t\t} else if (isMacintosh) {",
    "\t\t\tnativeManagedSettingsService = disposables.add(new NativeManagedSettingsService(logService, GITHUB_COPILOT_MACOS_BUNDLE_ID));",
    "\t\t}",
    "\t\tif (nativeManagedSettingsService) {",
    "\t\t\tservices.set(INativeManagedSettingsService, nativeManagedSettingsService);",
    "\t\t} else {",
    "\t\t\tservices.set(INativeManagedSettingsService, new NullNativeManagedSettingsService());",
    "\t\t}",
    "",
    "\t\t// File-based managed settings",
    "\t\tlet fileManagedSettingsPath: string | undefined;",
    "\t\tif (isWindows) {",
    "\t\t\tconst programFiles = process.env['ProgramFiles'];",
    "\t\t\tif (programFiles) {",
    "\t\t\t\tfileManagedSettingsPath = join(programFiles, MANAGED_SETTINGS_WINDOWS_DIR, MANAGED_SETTINGS_FILE_NAME);",
    "\t\t\t}",
    "\t\t} else if (isMacintosh) {",
    "\t\t\tfileManagedSettingsPath = MANAGED_SETTINGS_MACOS_FILE_PATH;",
    "\t\t} else if (isLinux) {",
    "\t\t\tfileManagedSettingsPath = MANAGED_SETTINGS_LINUX_FILE_PATH;",
    "\t\t}",
    "\t\tif (fileManagedSettingsPath) {",
    "\t\t\tconst fileManagedSettingsService = disposables.add(new FileManagedSettingsService(URI.file(fileManagedSettingsPath), fileService, logService));",
    "\t\t\tservices.set(IFileManagedSettingsService, fileManagedSettingsService);",
    "\t\t} else {",
    "\t\t\tservices.set(IFileManagedSettingsService, new NullFileManagedSettingsService());",
    "\t\t}",
    "",
    ""
  ].join('\n'));

  writeFixture(dir, 'src/vs/workbench/contrib/welcomeOnboarding/browser/welcomeOnboarding.contribution.ts', [
    "import { localize2 } from '../../../../nls.js';",
    "import { OnboardingVariationA } from './onboardingVariationA.js';",
    "",
    "registerSingleton(IOnboardingService, OnboardingVariationA, InstantiationType.Delayed);"
  ].join('\n') + '\n');

  const result = spawnSync(process.execPath, [patchScript], {
    encoding: 'utf8',
    env: { ...process.env, VSCODE_SOURCE_DIR: dir }
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const app = fs.readFileSync(path.join(dir, 'src/vs/code/electron-main/app.ts'), 'utf8');
  const main = fs.readFileSync(path.join(dir, 'src/vs/code/electron-main/main.ts'), 'utf8');
  const onboarding = fs.readFileSync(path.join(dir, 'src/vs/workbench/contrib/welcomeOnboarding/browser/welcomeOnboarding.contribution.ts'), 'utf8');

  for (const marker of ['OnboardingTryoutHandoff', 'nativeManagedSettings', 'fileManagedSettings', 'openAgentsWindow', "args['agents']", 'parseExternalAgentsWindowNewSessionLinkUri']) {
    assert.equal(app.includes(marker), false, 'app.ts retains ' + marker);
  }
  for (const marker of ['NativeManagedSettingsService', 'FileManagedSettingsService', 'INativeManagedSettingsService', 'IFileManagedSettingsService']) {
    assert.equal(main.includes(marker), false, 'main.ts retains ' + marker);
  }
  assert.equal(onboarding.includes('OnboardingVariationA'), false);
  assert.equal(onboarding.includes('SanaOnboardingService'), true);
});

test('SANA upstream patch fails closed when the pinned upstream structure changes', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sana-engine-patch-negative-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of [
    'src/vs/code/electron-main/app.ts',
    'src/vs/code/electron-main/main.ts',
    'src/vs/workbench/contrib/welcomeOnboarding/browser/welcomeOnboarding.contribution.ts'
  ]) writeFixture(dir, file, '// unexpected upstream content\n');
  const result = spawnSync(process.execPath, [patchScript], {
    encoding: 'utf8',
    env: { ...process.env, VSCODE_SOURCE_DIR: dir }
  });
  assert.notEqual(result.status, 0, 'patch must stop instead of silently producing a partially customized IDE');
  assert.match(result.stderr, /could not find expected upstream section/);
});
