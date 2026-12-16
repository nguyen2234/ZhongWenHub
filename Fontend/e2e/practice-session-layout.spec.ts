import { test, expect } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';

test('practice navigation stays below the exercise on desktop and mobile', async ({ page }) => {
  await page.goto('/ZhongWenHub/login');
  await page.locator('#login-email').fill(testCredentials.student.email);
  await page.locator('#login-password').fill(testCredentials.student.password());
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
  await page.goto('/ZhongWenHub/practice');
  await page.locator('[data-format-type="multiple-choice"] button').click();

  const exercise = page.locator('.practice-exercise-surface');
  const footer = page.locator('.practice-session-footer');
  const previous = footer.getByRole('button', { name: 'Câu trước' });
  const next = footer.getByRole('button', { name: 'Câu tiếp theo' });
  await expect(exercise).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(next).toBeDisabled();
  expect(await footer.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  const exerciseBox = await exercise.boundingBox();
  const footerBox = await footer.boundingBox();
  expect(exerciseBox && footerBox && footerBox.y >= exerciseBox.y + exerciseBox.height).toBeTruthy();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();

  await exercise.getByRole('button', { name: /^A\s/ }).click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
});
