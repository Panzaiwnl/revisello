import { expect, test } from '@playwright/test';

test.describe('Revisello Web Smoke E2E', () => {
  test('renders login screen and navigates to register and forgot-password', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Entrar no Revisello' })).toBeVisible();

    await page.getByRole('link', { name: 'Criar conta grátis' }).click();
    await expect(page.getByRole('heading', { name: 'Criar conta no Revisello' })).toBeVisible();

    await page.getByRole('link', { name: 'Entrar' }).click();
    await page.getByRole('link', { name: 'Esqueceu a senha?' }).click();
    await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible();
  });

  test('displays friendly unavailable message for invalid external portal token', async ({
    page,
  }) => {
    await page.goto('/p/token-invalido-e2e');
    await expect(page.getByRole('heading', { name: 'Link indisponível' })).toBeVisible();
  });
});
