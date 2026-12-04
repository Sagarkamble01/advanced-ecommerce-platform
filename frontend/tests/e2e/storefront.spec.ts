import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  'C:/Users/SAGAR/.gemini/antigravity/brain/a05e7b39-4a55-4686-9a00-9a173d6e4a5c/screenshots';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function assertLightThemeOnly(page: Page, routeLabel: string) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      img.scrollIntoView({ behavior: 'instant' });
    }
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
              setTimeout(resolve, 2500);
            }),
      ),
    );
    window.scrollTo(0, 0);
  });

  const results = await page.evaluate(() => {
    const selectors = ['html', 'body', 'header', 'main', 'footer'];
    const issues: string[] = [];

    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const bg = getComputedStyle(el).backgroundColor;
      if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') continue;
      const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        const [, r, g, b] = match.map(Number);
        if ((r ?? 255) < 210 || (g ?? 255) < 210 || (b ?? 255) < 210) {
          issues.push(`${sel} has non-bright background: ${bg}`);
        }
      }
    }

    const brokenImages = Array.from(document.querySelectorAll('img'))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || img.alt);

    return { issues, brokenImages };
  });

  expect(results.issues, `Dark background found on ${routeLabel}`).toEqual([]);
  expect(results.brokenImages, `Broken images found on ${routeLabel}`).toEqual([]);
}

const PUBLIC_ROUTES = [
  { name: 'home', path: '/' },
  { name: 'shop', path: '/shop' },
  { name: 'product-detail', path: '/products/volterra-alabaster-vessel' },
  { name: 'about', path: '/about' },
  { name: 'contact', path: '/contact' },
  { name: 'faq', path: '/faq' },
  { name: 'shipping-returns', path: '/shipping-returns' },
  { name: 'privacy-policy', path: '/privacy-policy' },
  { name: 'terms', path: '/terms' },
  { name: 'login', path: '/login' },
  { name: 'register', path: '/register' },
  { name: 'forgot-password', path: '/forgot-password' },
  { name: 'not-found', path: '/non-existent-luxury-piece' },
];

test.describe('Stage 6 E2E Flows & Light-Theme Visual Audit', () => {
  test('renders all public pages with bright light theme on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route.path, { waitUntil: 'load' });
      await assertLightThemeOnly(page, `${route.name} (desktop)`);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `desktop-${route.name}.png`),
        fullPage: false,
      });
    }
  });

  test('renders all public pages with bright light theme on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route.path, { waitUntil: 'load' });
      await assertLightThemeOnly(page, `${route.name} (mobile)`);
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `mobile-${route.name}.png`),
        fullPage: false,
      });
    }
  });

  test('executes authenticated shopping, cart, checkout, account, orders, and admin flows', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Login via seeded admin account
    page.on('response', (res) => {
      if (res.url().includes('/api/v1/auth/')) {
        console.log('AUTH_RESPONSE', res.status(), res.url());
      }
    });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('#login-email', 'admin@maisonlumiere.example');
    await page.fill('#login-password', 'AdminLuxury2026!');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/account', { timeout: 25000 });
    await assertLightThemeOnly(page, 'account');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-account.png') });

    // 2. Navigate to product detail & add to bag
    await page.goto('/products/volterra-alabaster-vessel', { waitUntil: 'networkidle' });
    await page.click('button:has-text("Add to Shopping Bag")');
    await expect(page.locator('text=added to your bag')).toBeVisible();

    // 3. Visit Cart
    await page.goto('/cart', { waitUntil: 'networkidle' });
    await assertLightThemeOnly(page, 'cart');
    await expect(page.locator('text=Volterra Alabaster Sculpted Vessel')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-cart.png') });

    // 4. Visit Checkout
    await page.goto('/checkout', { waitUntil: 'networkidle' });
    await assertLightThemeOnly(page, 'checkout');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-checkout.png') });

    // 5. Visit Orders & Admin Console
    await page.goto('/account/orders', { waitUntil: 'networkidle' });
    await assertLightThemeOnly(page, 'account-orders');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-orders.png') });

    await page.goto('/admin', { waitUntil: 'networkidle' });
    await assertLightThemeOnly(page, 'admin');
    await expect(page.locator('text=Atelier Management')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-admin.png') });
  });
});
