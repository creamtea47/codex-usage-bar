// Capture the real window components with isolated, read-only sample data.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { strict as assert } from 'node:assert';

const folder = resolve(process.argv[2] ?? 'artifacts/screenshots');
await mkdir(folder, { recursive: true });
const fixture = fileURLToPath(new URL('./screenshots/fixture.mjs', import.meta.url));
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
  plugins: [
    {
      name: 'docs-fixtures',
      enforce: 'pre',
      resolveId(id) {
        if (id === '@/platform/desktop' || id === '@/platform/ipc') return fixture;
        if (id.startsWith('@tauri-apps/')) throw new Error('Unexpected native SDK in screenshot build');
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  for (const lang of ['zh', 'en']) {
    const page = await browser.newPage({
      locale: lang === 'zh' ? 'zh-CN' : 'en-US',
      timezoneId: 'Asia/Shanghai',
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.clock.setFixedTime(new Date('2026-12-13T14:00:00+08:00'));
    async function capture(name) {
      await page.mouse.move(0, 0);
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.screenshot({
        path: resolve(folder, name + '-' + lang + '.png'),
        animations: 'disabled',
        omitBackground: true,
      });
    }
    for (const [name, theme, width, height, flags] of [
      ['compact-main', 'light', 340, 405, ''],
      ['dashboard-light', 'light', 460, 405, ''],
      ['dashboard-dark', 'dark', 460, 429, '&extra'],
      ['retry', 'light', 460, 475, '&offline'],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(origin + '/?window=main&lang=' + lang + '&theme=' + theme + flags);
      await page.getByText('93%', { exact: true }).waitFor();
      await page.getByText(/≥ 71%/).waitFor();
      await page.locator('[data-theme-mode="' + theme + '"]').waitFor();
      await capture(name);
      if (name === 'compact-main' || name === 'dashboard-light') {
        await page.setViewportSize({ width, height: 260 });
        // Give the widget's media query subscription time to render compact rows.
        const section = page.locator('section').filter({ has: page.locator('article') });
        await page
          .waitForFunction(
            (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
            await section.elementHandle(),
            { timeout: 3000 },
          )
          .catch(() => errors.push(lang + ' widget overflows at ' + width + '×260'));
      }
    }
    await page.setViewportSize({ width: 850, height: 600 });
    await page.goto(origin + '/?window=settings&lang=' + lang);
    const nav = page.locator('nav [role="button"]');
    const sections = [
      'accounts-credits',
      'display',
      'refresh',
      'notifications',
      'trends',
      'startup',
      'about',
    ];
    await nav.nth(sections.length - 1).waitFor();
    assert.equal(await nav.count(), sections.length);
    const content = page.locator('main > section').last();
    for (const [idx, name] of sections.entries()) {
      const width = name === 'trends' ? 1020 : 850;
      await page.setViewportSize({ width, height: 560 });
      await nav.nth(idx).click();
      await page.locator('nav [aria-current="page"]').waitFor();
      if (name === 'trends') await page.locator('.recharts-surface').first().waitFor();
      if (name === 'accounts-credits')
        await page
          .getByText(/2026.12.15|12.15.2026/)
          .first()
          .waitFor();
      if (name === 'notifications') await page.getByRole('spinbutton').first().waitFor();
      await page.evaluate(() => globalThis.document.fonts.ready);
      const height = await content.evaluate((el) => Math.ceil(el.scrollHeight));
      await page.setViewportSize({ width, height });
      await content.evaluate((el) => (el.scrollTop = 0));
      await capture(name);
      await page.setViewportSize({ width: 620, height: 420 });
      // Recharts schedules responsive layout in a ResizeObserver after viewport changes.
      await page
        .waitForFunction((el) => el.scrollWidth <= el.clientWidth + 1, await content.elementHandle(), {
          timeout: 3000,
        })
        .catch(() => {});
      const overflow = await content.evaluate((el) => el.scrollWidth - el.clientWidth);
      if (overflow > 1) errors.push(name + ' overflows narrow window by ' + overflow);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
