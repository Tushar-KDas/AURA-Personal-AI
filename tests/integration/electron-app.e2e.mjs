import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const tempUserData = await fs.mkdtemp(path.join(os.tmpdir(), 'aura-e2e-'));
const screenshotDir = 'C:/Users/Gigabyte/.gemini/antigravity/brain/ccd268ce-6401-4b4a-b9c2-0c374dd12ad8/scratch';
await fs.mkdir(screenshotDir, { recursive: true });

console.log('Launching AURA Electron E2E with userData:', tempUserData);

async function launchApp() {
  const electronApp = await electron.launch({
    args: [path.join(projectRoot, 'dist-electron/main/index.js'), `--user-data-dir=${tempUserData}`],
    cwd: projectRoot,
  });

  // Wait for both main dashboard and mascot windows
  const windows = [];
  const start = Date.now();
  while (Date.now() - start < 15000) {
    const current = electronApp.windows();
    if (current.length >= 2) {
      windows.push(...current);
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (windows.length === 0) {
    windows.push(await electronApp.firstWindow());
  }

  let mainPage = null;
  let mascotPage = null;
  for (const w of windows) {
    const title = await w.title().catch(() => '');
    if (title.includes('Mascot')) mascotPage = w;
    else mainPage = w;
  }
  mainPage = mainPage ?? windows[0];
  return { electronApp, mainPage, mascotPage };
}

try {
  // --- RUN 1: Onboarding, Security Audit, Navigation, Create Data ---
  const { electronApp, mainPage, mascotPage } = await launchApp();

  await mainPage.waitForLoadState('domcontentloaded');
  await mainPage.waitForTimeout(1000);

  // Security check in Renderer
  const secAudit = await mainPage.evaluate(() => ({
    hasRequire: typeof window['require'] !== 'undefined',
    hasProcess: typeof window['process'] !== 'undefined',
    hasAuraBridge: typeof window.aura === 'object' && window.aura !== null,
    hasRawIpc: typeof window.aura?.['ipcRenderer'] !== 'undefined',
  }));
  assert.equal(secAudit.hasRequire, false, 'nodeIntegration must be false');
  assert.equal(secAudit.hasProcess, false, 'process must not be exposed');
  assert.equal(secAudit.hasAuraBridge, true, 'window.aura bridge must exist');
  assert.equal(secAudit.hasRawIpc, false, 'raw ipcRenderer must not be exposed');

  // Verify Mascot Window exists and supports repositioning within display bounds
  assert.ok(mascotPage, 'Floating Mascot window must launch alongside dashboard');
  await mascotPage.waitForLoadState('domcontentloaded');
  const movedPos = await mascotPage.evaluate(() => window.aura.mascot.setPosition(180, 180));
  assert.ok(movedPos && typeof movedPos.x === 'number' && typeof movedPos.y === 'number', 'Mascot reposition should succeed');
  await mascotPage.waitForTimeout(350); // allow debounced mascot position save
  await mascotPage.screenshot({ path: path.join(screenshotDir, 'e2e-mascot.png') });

  // Onboarding screen
  await mainPage.getByText('Welcome to AURA Personal AI').waitFor({ timeout: 10000 });
  await mainPage.screenshot({ path: path.join(screenshotDir, 'e2e-onboarding.png') });
  await mainPage.getByRole('button', { name: /Start Offline First/i }).click();

  // Overview Dashboard
  await mainPage.getByText("I'm AURA").waitFor({ timeout: 10000 });
  await mainPage.waitForTimeout(500);
  await mainPage.screenshot({ path: path.join(screenshotDir, 'e2e-overview.png') });

  // Navigate to Companion Chat
  await mainPage.getByRole('button', { name: 'Companion', exact: true }).click();
  await mainPage.getByText('Bilingual Bengali & English').waitFor();

  // Navigate to Voice Lab
  await mainPage.getByRole('button', { name: 'Voice Lab', exact: true }).click();
  await mainPage.getByText('Voice Lab & Bilingual Auditions').waitFor();

  // Navigate to Memory Center and save a real memory
  await mainPage.getByRole('button', { name: 'Memory', exact: true }).click();
  await mainPage.getByPlaceholder('Short title...').fill('E2E Persisted Memory');
  await mainPage.getByPlaceholder('Fact or preference for AURA to remember...').fill('Loves Bengali & English design workflows');
  await mainPage.getByRole('button', { name: 'Save Memory' }).click();
  await mainPage.getByText('Loves Bengali & English design workflows', { exact: true }).waitFor();

  // Navigate to My Projects and save a project
  await mainPage.getByRole('button', { name: 'My Projects', exact: true }).click();
  await mainPage.getByPlaceholder('New project name...').fill('AURA E2E Milestone');
  await mainPage.getByRole('button', { name: 'Add Project' }).click();
  await mainPage.getByRole('heading', { name: 'AURA E2E Milestone' }).waitFor();

  // Navigate to PC Tools & run local System Status check + safe clipboard roundtrip (restoring original clipboard)
  await mainPage.getByRole('button', { name: 'PC Tools', exact: true }).click();
  await mainPage.getByText('Windows PC Tools & Safe Automation').waitFor();
  await mainPage.getByText('RAM:').waitFor();
  const toolRoundtrip = await mainPage.evaluate(async () => {
    const sys = await window.aura.tools.execute('get_system_stats', {});
    const prevClip = await window.aura.tools.execute('clipboard_read', {});
    const origText = (prevClip.data && typeof prevClip.data === 'object' && 'text' in prevClip.data)
      ? String(prevClip.data.text ?? '')
      : '';
    const marker = 'AURA-E2E-CLIPBOARD-CHECK';
    const writeRes = await window.aura.tools.execute('clipboard_write', { text: marker });
    const readRes = await window.aura.tools.execute('clipboard_read', {});
    await window.aura.tools.execute('clipboard_write', { text: origText });
    const models = await window.aura.ai.getModels();
    return {
      sysOk: sys.success,
      ramGb: sys.data?.totalRamGb,
      writeOk: writeRes.success,
      readText: readRes.data?.text,
      models,
    };
  });
  assert.equal(toolRoundtrip.sysOk, true, 'get_system_stats tool must succeed');
  assert.ok(typeof toolRoundtrip.ramGb === 'number' && toolRoundtrip.ramGb > 0, 'RAM stats should be numeric');
  assert.equal(toolRoundtrip.writeOk, true, 'clipboard_write tool must succeed');
  assert.equal(toolRoundtrip.readText, 'AURA-E2E-CLIPBOARD-CHECK', 'clipboard_read must reflect clipboard_write');
  const paidBlocked = toolRoundtrip.models.some((m) => m.status === 'paid-blocked' && m.freeTierEligible === false);
  assert.equal(paidBlocked, true, 'Verified model registry should transparently list paid-only models as excluded in Free-Only mode');

  // Navigate to Screen Vision (must be disabled by default)
  await mainPage.getByRole('button', { name: 'Screen Vision', exact: true }).click();
  await mainPage.getByText('Screen Vision is Paused for Privacy').waitFor();

  // Navigate to Daily Briefing
  await mainPage.getByRole('button', { name: 'Daily Briefing', exact: true }).click();
  await mainPage.getByText('Daily Briefing (Free Public RSS)').waitFor();

  // Navigate to Mobile Remote (must be disabled by default)
  await mainPage.getByRole('button', { name: 'Mobile Remote', exact: true }).click();
  await mainPage.getByRole('button', { name: 'Activate Mobile Remote' }).waitFor();

  // Navigate to Voice Studio
  await mainPage.getByRole('button', { name: 'Voice Studio', exact: true }).click();
  await mainPage.getByText('Live Voice Studio').waitFor();
  await mainPage.screenshot({ path: path.join(screenshotDir, 'e2e-voice-studio.png') });

  // Navigate to Settings & Diagnostics
  await mainPage.getByRole('button', { name: 'Settings', exact: true }).click();
  await mainPage.getByText('Enforce FREE-ONLY Mode ($0/month)').waitFor();

  await mainPage.getByRole('button', { name: /About & Diagnostics/i }).click();
  await mainPage.getByText('Verified Gemini Model Registry').waitFor();

  // Quit cleanly (window.close minimizes to tray, so force quit via electronApp.evaluate)
  await electronApp.evaluate(async ({ app }) => {
    app.exit(0);
  });
  await electronApp.close();

  // --- RUN 2: Relaunch with SAME userData and verify persistence ---
  const run2 = await launchApp();
  await run2.mainPage.waitForLoadState('domcontentloaded');
  await run2.mainPage.getByText("I'm AURA").waitFor({ timeout: 10000 });
  await run2.mainPage.getByRole('button', { name: 'Memory', exact: true }).click();
  await run2.mainPage.getByText('Loves Bengali & English design workflows', { exact: true }).waitFor({ timeout: 8000 });
  await run2.mainPage.getByRole('button', { name: 'My Projects', exact: true }).click();
  await run2.mainPage.getByText('AURA E2E Milestone', { exact: true }).first().waitFor({ timeout: 8000 });

  // Verify mascot position persisted in userData settings across restart
  const persistedSettings = await run2.mainPage.evaluate(() => window.aura.settings.get());
  assert.equal(typeof persistedSettings.appearance.mascotPosition.x, 'number', 'Persisted mascot X coordinate expected');
  assert.equal(typeof persistedSettings.appearance.mascotPosition.y, 'number', 'Persisted mascot Y coordinate expected');

  await run2.electronApp.evaluate(async ({ app }) => {
    app.exit(0);
  });
  await run2.electronApp.close();

  console.log('ALL ELECTRON E2E CHECKS PASSED!');
} finally {
  await fs.rm(tempUserData, { recursive: true, force: true }).catch(() => {});
}
