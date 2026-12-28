import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

const password = 'e2e-pass-1';
const signUp = async (page) => {
  const username = `pw-${randomUUID().slice(0, 12)}`;
  await page.goto('/');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.locator('#who')).toHaveText(username);
  return username;
};
const addTask = async (page, title) => {
  await page.getByLabel('New task').fill(title);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible();
};

test('user can register, log out and log in', async ({ page }) => {
  const username = await signUp(page);
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('#who')).toHaveText(username);
});

test('wrong password shows an error', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Username').fill('nobody-here');
  await page.getByLabel('Password').fill('wrong-pass-1');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong username or password');
});

test('user can add, complete and delete a task that survives reload', async ({ page }) => {
  await signUp(page);
  await addTask(page, 'Finish DevOps project');
  await page.getByRole('checkbox', { name: 'Finish DevOps project' }).check();
  await expect(page.locator('li.done')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Finish DevOps project' })).toBeChecked();
  await page.getByRole('button', { name: 'Delete Finish DevOps project' }).click();
  await expect(page.getByText('No tasks yet')).toBeVisible();
});

test('task text is never run as HTML', async ({ page }) => {
  await signUp(page);
  await addTask(page, '<img src=x>');
  await expect(page.locator('#tasks img')).toHaveCount(0);
});
