import { expect, test } from '@playwright/test';

test('keeps the lobby and table usable on a phone width', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.getByLabel('ニックネーム').fill('スマホ');
  await page.getByTestId('enter-room').click();
  await expect(page.getByRole('heading', { name: 'ロビー' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.getByTestId('start-match').click();
  await expect(page.getByLabel('手札')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.fighter')).toHaveCount(0);
  await expect(page.locator('.zone.acting')).toHaveCount(1);
  await expect(page.getByText('あなたの番')).toHaveCount(0);
  await expect(page.getByText('相手の番')).toHaveCount(0);
  await expect(page.locator('.felt-table').getByLabel('手札')).toHaveCount(0);
  await expect(page.locator('.field-play strong')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
