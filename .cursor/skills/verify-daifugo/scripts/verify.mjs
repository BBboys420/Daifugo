#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const port = 4180;
const origin = `http://127.0.0.1:${port}`;
const artifacts = process.env.VERIFY_ARTIFACT_DIR ?? '/opt/cursor/artifacts';
mkdirSync(artifacts, { recursive: true });

function run(command, args, env = {}) {
  return spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...env } });
}

async function waitHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(`${origin}/health`);
      if (response.ok) return;
    } catch {
      // server is still starting
    }
    await delay(250);
  }
  throw new Error('health check failed');
}

async function act(page) {
  if (await page.getByRole('heading', { name: '対戦結果' }).isVisible().catch(() => false)) return;
  const play = page.getByTestId('play-cards');
  const pass = page.getByTestId('pass-turn');
  const move = page.getByTestId('legal-moves').locator('[data-cards]').first();
  if (await move.count()) {
    const cards = (await move.getAttribute('data-cards'))?.split(',') ?? [];
    for (const card of cards) await page.locator(`[data-card="${card}"]`).click();
    if (await play.isEnabled()) {
      await play.click();
      return;
    }
  }
  if (await pass.isEnabled().catch(() => false)) await pass.click();
}

const build = run('npm', ['run', 'build']);
const buildCode = await new Promise((resolve) => build.on('exit', resolve));
if (buildCode !== 0) process.exit(buildCode ?? 1);

try {
  const alreadyUp = await fetch(`${origin}/health`).then((response) => response.ok).catch(() => false);
  if (alreadyUp) throw new Error(`port ${port} is already serving; stop that process before verify`);
} catch (error) {
  if (error instanceof Error && error.message.includes('already serving')) throw error;
}

const server = run('node', ['dist/server/index.js'], {
  HOST: '127.0.0.1',
  PORT: String(port),
  DAIFUGO_CPU_MS: '80',
  DAIFUGO_TURN_MS: '20000',
});
server.on('exit', (code) => {
  if (code) process.exitCode = code;
});

try {
  await waitHealth();
  const health = await fetch(`${origin}/health`).then((response) => response.json());
  if (!health.ok) throw new Error('doctor failed');

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: artifacts, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();

  await page.goto(`${origin}/`);
  await page.screenshot({ path: `${artifacts}/entry.png`, fullPage: true });
  await page.goto(`${origin}/guide`);
  await page.getByRole('heading', { name: '遊び方' }).waitFor();
  await page.screenshot({ path: `${artifacts}/guide.png`, fullPage: true });

  await page.goto(`${origin}/`);
  await page.getByLabel('ニックネーム').fill('ホスト');
  await page.getByTestId('enter-room').click();
  await page.getByRole('heading', { name: 'ロビー' }).waitFor();
  await page.getByRole('button', { name: '連盟4人制ベース' }).click();
  await page.screenshot({ path: `${artifacts}/lobby.png`, fullPage: true });
  await page.getByTestId('start-match').click();
  await page.getByLabel('手札').waitFor();
  await page.screenshot({ path: `${artifacts}/table-desktop.png`, fullPage: true });

  for (let step = 0; step < 250; step++) {
    if (await page.getByRole('heading', { name: '対戦結果' }).isVisible().catch(() => false)) break;
    await act(page);
    await delay(80);
  }
  await page.getByRole('heading', { name: '対戦結果' }).waitFor();
  await page.screenshot({ path: `${artifacts}/results.png`, fullPage: true });
  await page.getByTestId('next-game').click();
  await page.getByRole('heading', { name: '階級交換' }).waitFor({ timeout: 10_000 });

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await mobile.newPage();
  await phone.goto(`${origin}/`);
  await phone.getByLabel('ニックネーム').fill('スマホ');
  await phone.getByTestId('enter-room').click();
  await phone.getByRole('heading', { name: 'ロビー' }).waitFor();
  await phone.getByTestId('start-match').click();
  await phone.getByLabel('手札').waitFor();
  await phone.screenshot({ path: `${artifacts}/table-mobile.png`, fullPage: true });

  const video = page.video();
  await context.close();
  await mobile.close();
  await browser.close();
  if (video) {
    const recorded = await video.path();
    const { copyFileSync } = await import('node:fs');
    copyFileSync(recorded, `${artifacts}/playthrough.webm`);
  }
  console.log(`verified ${artifacts}`);
} finally {
  server.kill('SIGTERM');
}
