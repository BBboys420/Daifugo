import { expect, test } from '@playwright/test';

test('creates a room from the top page and shows the lobby', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '友だちと囲む、大富豪。' })).toBeVisible();
  await page.getByLabel('ニックネーム').fill('ホスト');
  await page.getByTestId('enter-room').click();
  await expect(page.getByRole('heading', { name: 'ロビー' })).toBeVisible();
  await expect(page.getByTestId('copy-invite')).toBeVisible();
});

test('shows a guide and rejects a bad nickname', async ({ page }) => {
  await page.goto('/guide');
  await expect(page.getByRole('heading', { name: '遊び方' })).toBeVisible();
  await page.goto('/');
  await page.getByLabel('ニックネーム').fill('');
  await page.getByTestId('enter-room').click();
  await expect(page.getByLabel('ニックネーム')).toBeVisible();
});

test('shows an error for a missing room', async ({ page }) => {
  await page.goto('/room/aaaaaaaaaaaaaaaa');
  await expect(page.getByRole('alert')).toContainText('部屋が見つかりません');
});

test('shows an error for a malformed invite', async ({ page }) => {
  await page.goto('/room/not-a-code');
  await expect(page.getByRole('alert')).toContainText('招待リンクの形式が正しくありません');
});
