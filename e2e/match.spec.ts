import { expect, test, type Page } from '@playwright/test';

async function startSolo(page: Page) {
  await page.goto('/');
  await page.getByLabel('ニックネーム').fill('ホスト');
  await page.getByTestId('enter-room').click();
  await expect(page.getByRole('heading', { name: 'ロビー' })).toBeVisible();
  await page.getByTestId('start-match').click();
}

async function act(page: Page) {
  if (await page.getByRole('heading', { name: '対戦結果' }).isVisible().catch(() => false)) return;
  if (await page.getByRole('heading', { name: '階級交換' }).isVisible().catch(() => false)) {
    const confirm = page.getByRole('button', { name: '交換する' });
    if (await confirm.isVisible().catch(() => false)) {
      const playable = page.locator('.hand .card.playable');
      const count = await playable.count();
      for (let i = 0; i < count && !(await confirm.isEnabled()); i++) await playable.nth(i).click();
      if (await confirm.isEnabled()) await confirm.click();
    }
    return;
  }
  const play = page.getByTestId('play-cards');
  const pass = page.getByTestId('pass-turn');
  const bomb = page.locator('.choice button').first();
  if (await bomb.isVisible().catch(() => false)) {
    await bomb.click();
    return;
  }
  const skipFour = page.getByRole('button', { name: '見送る' });
  if (await skipFour.isVisible().catch(() => false)) {
    const four = page.locator('.hand .card.playable').first();
    if (await four.count()) {
      await four.click();
      if (await play.isEnabled()) {
        await play.click();
        return;
      }
    }
    await skipFour.click();
    return;
  }
  const move = page.getByTestId('legal-moves').locator('[data-cards]').first();
  if (await move.count()) {
    const cards = (await move.getAttribute('data-cards'))?.split(',') ?? [];
    for (const card of cards) await page.locator(`[data-card="${card}"]`).click();
    if (await play.isEnabled()) {
      await play.click();
      return;
    }
  }
  const choiceCard = page.locator('.hand .card.playable').first();
  if ((await choiceCard.count()) && (await play.isEnabled().catch(() => false)) === false) {
    await choiceCard.click();
    if (await play.isEnabled()) {
      await play.click();
      return;
    }
  }
  if (await pass.isEnabled().catch(() => false)) await pass.click();
}

test('starts a cpu match, plays or passes, and can reach results', async ({ page }) => {
  test.setTimeout(120_000);
  await startSolo(page);
  await expect(page.getByLabel('手札')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('link', { name: '遊び方' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /効果音/ })).toHaveCount(0);
  await expect(page.locator('.portrait')).toHaveCount(0);
  await expect(page.locator('.fighter')).toHaveCount(0);
  await expect(page.locator('.zone.acting')).toHaveCount(1);
  await expect(page.locator('.seat-name').first()).toBeVisible();
  await expect(page.getByText('この人の番')).toHaveCount(0);
  await expect(page.getByText('あなたの番')).toHaveCount(0);
  await expect(page.getByText('相手の番')).toHaveCount(0);
  await expect(page.locator('.felt-table').getByLabel('手札')).toHaveCount(0);
  await expect(page.locator('.hand-panel').getByLabel('手札')).toBeVisible();
  await expect(page.locator('.field-play strong')).toHaveCount(0);
  await expect(page.locator('.field-under')).toHaveCount(0);
  await expect(page.getByRole('group', { name: '効果音の種類' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'ステージ' })).toHaveCount(0);
  await expect(page.getByLabel('リアクション')).toHaveCount(0);
  let sawUnder = false;
  for (let step = 0; step < 250; step++) {
    if (await page.getByRole('heading', { name: '対戦結果' }).isVisible().catch(() => false)) break;
    if (!sawUnder && (await page.locator('.field-under .card').count()) > 0) {
      sawUnder = true;
      await expect(page.locator('.field-play .card').first()).toBeVisible();
      await expect(page.locator('.field-play strong')).toHaveCount(0);
    }
    await act(page);
    await page.waitForTimeout(80);
  }
  expect(sawUnder).toBe(true);
  await expect(page.getByRole('heading', { name: '対戦結果' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('next-game')).toBeVisible();
  await page.getByTestId('next-game').click();
  await expect(page.getByLabel('手札')).toBeVisible({ timeout: 10_000 });
});

test('lets a second browser join from the invite link', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  await host.goto('/');
  await host.getByLabel('ニックネーム').fill('ホスト');
  await host.getByTestId('enter-room').click();
  await expect(host.getByRole('heading', { name: 'ロビー' })).toBeVisible();
  const url = host.url();
  expect(url).toMatch(/\/room\/[a-f0-9]{16}$/);
  const guest = await guestContext.newPage();
  await guest.goto(url);
  await expect(guest.getByLabel('ニックネーム')).toBeVisible();
  await guest.getByLabel('ニックネーム').fill('ゲスト');
  await guest.getByTestId('enter-room').click();
  await expect(guest.getByRole('heading', { name: 'ロビー' })).toBeVisible({ timeout: 10_000 });
  await expect(guest.getByText('ゲスト')).toBeVisible();
  await expect(host.getByText('ゲスト')).toBeVisible();
  await hostContext.close();
  await guestContext.close();
});
