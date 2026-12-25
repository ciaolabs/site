// Run against a production build served by npm run preview.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseURL = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    let requests = 0;
    await page.route('**/forms/embed/v2.js', route => {
      requests++;
      return route.fulfill({
        contentType: 'application/javascript',
        body: 'window.hbspt = {forms: {create: config => window.forms.push(config)}}',
      });
    });
    await page.addInitScript(() => { window.forms = []; });
    // The critical styles should work without either legacy asset.
    await page.route('**/_hej/style.css', route => route.abort());
    await page.route('**/_hej/main.js', route => route.abort());
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('.c--preloader-a').isVisible(), false);
    assert.ok(await page.locator('h1 .js-wa').isVisible());
    const menu = page.locator('.c--burger-a');
    await menu.click();
    assert.equal(await page.locator('.c--nav-a').evaluate(el => getComputedStyle(el).pointerEvents), 'auto');
    await menu.click();
    assert.equal(await page.locator('.c--nav-a').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    assert.equal(requests, 0);
    const modal = page.locator('#modal-1');
    await modal.evaluate(el => el.classList.add('g--modal-01--is-active'));
    await page.waitForFunction(() => window.forms.length === 1);
    await modal.evaluate(el => {
      el.classList.remove('g--modal-01--is-active');
      el.classList.add('g--modal-01--is-active');
    });
    assert.equal(requests, 1);
    assert.deepEqual(await page.evaluate(() => window.forms), [{
      region: 'na1',
      portalId: '47566911',
      formId: '904f0ca6-39c8-47f8-97d2-8f7cd7911d4f',
      target: '.g--form-hubspot-01',
    }]);
    await page.close();

    // With the animation bundle enabled, its image scan must not eagerly
    // request the below-fold logos. Use a local response for the logo check.
    const normal = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    let logos = 0;
    await normal.route('**/image/companies/**', route => {
      logos++;
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"/>',
      });
    });
    await normal.goto('/');
    await normal.waitForFunction(() => window.customScroll);
    assert.equal(logos, 0);
    const first = normal.locator('.c--marquee-d img').first();
    await first.evaluate(img => img.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await normal.waitForFunction(() => document.querySelector('.c--marquee-d img').naturalWidth > 0);
    assert.ok(logos > 0);
    await normal.close();
  }
} finally {
  await browser.close();
}
