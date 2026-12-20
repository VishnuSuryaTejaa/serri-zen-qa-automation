import { expect, Page } from '@playwright/test';

/**
 * Two-step login: email -> Continue -> password -> "Continue with Email".
 * All locators are role/placeholder based (no CSS/XPath coupling to the DOM).
 */
export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly emailInput = () => this.page.getByPlaceholder('Enter your Email');
  readonly continueButton = () => this.page.getByRole('button', { name: 'Continue', exact: true });
  readonly passwordInput = () => this.page.getByPlaceholder('Enter Password');
  readonly submitButton = () => this.page.getByRole('button', { name: 'Continue with Email' });

  async goto() {
    await this.page.goto('/');
    await expect(this.emailInput()).toBeVisible();
  }

  async login(username: string, password: string) {
    await this.emailInput().fill(username);
    await this.continueButton().click();
    await expect(this.passwordInput()).toBeVisible();
    await this.passwordInput().fill(password);
    await this.submitButton().click();
    // Successful login lands inside the app shell: the sidebar navigation renders.
    await expect(this.page.getByRole('link', { name: 'People' })).toBeVisible({ timeout: 30_000 });
  }
}
