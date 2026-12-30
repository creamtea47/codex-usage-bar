// Capture the real window components with isolated, read-only sample data.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'node:path';
import { copyFile, mkdir } from 'node:fs/promises';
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
      const redesigned = name === 'display' || name === 'notifications';
      const width = redesigned ? 880 : name === 'trends' ? 800 : 850;
      if (redesigned) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto(origin + '/?window=settings&lang=' + lang + '&theme=system');
      } else if (name === 'refresh') {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.goto(origin + '/?window=settings&lang=' + lang);
      }
      if (name === 'trends') {
        await page.clock.setFixedTime(new Date('2026-12-27T21:24:00+08:00'));
        await page.goto(origin + '/?window=settings&lang=' + lang + '&theme=dark&preview');
      }
      await page.setViewportSize({ width, height: redesigned ? 660 : 560 });
      await nav.nth(idx).click();
      await page.locator('nav [aria-current="page"]').waitFor();
      if (name === 'trends') {
        await page.locator('.recharts-surface').first().waitFor();
        await page.getByText(lang === 'zh' ? '当前周期' : 'Current', { exact: true }).waitFor();
      }
      if (name === 'accounts-credits')
        await page
          .getByText(/2026.12.15|12.15.2026/)
          .first()
          .waitFor();
      if (name === 'notifications') await page.getByRole('spinbutton').first().waitFor();
      if (name === 'display') await page.getByText(/120.3 MB/).waitFor();
      if (redesigned) await page.locator('[data-theme-mode="dark"]').waitFor();
      await page.evaluate(() => globalThis.document.fonts.ready);
      const height = await content.evaluate((el) => Math.ceil(el.scrollHeight));
      await page.setViewportSize({ width, height });
      await content.evaluate((el) => (el.scrollTop = 0));
      await capture(name);
      if (name === 'trends') {
        await page.getByRole('button', { name: lang === 'zh' ? '预测依据' : 'Forecast details' }).click();
        const basis = page.getByRole('region', { name: lang === 'zh' ? '预测依据' : 'Forecast details' });
        await basis.waitFor();
        await page.setViewportSize({ width, height: await content.evaluate((el) => el.scrollHeight) });
        await capture('trends-forecast');
        await page.keyboard.press('Escape');
        await basis.waitFor({ state: 'hidden' });
      }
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
    await page.setViewportSize({ width: 760, height: 560 });
    await nav.first().click();
    const details = page.getByRole('button', { name: /账号详情|Account details/ });
    await details.click();
    await page.getByRole('tabpanel').waitFor();
    await page.setViewportSize({ width: 760, height: await content.evaluate((el) => el.scrollHeight) });
    await content.evaluate((el) => (el.scrollTop = 0));
    await capture('accounts-details');
    const files = page.getByRole('tab', { name: lang === 'zh' ? '认证与文件' : 'Sign-in & files' });
    await files.click();
    await page.getByRole('button', { name: lang === 'zh' ? 'Codex 登录来源' : 'Codex login source' }).click();
    await page.setViewportSize({ width: 760, height: await content.evaluate((el) => el.scrollHeight) });
    await content.evaluate((el) => (el.scrollTop = 0));
    await capture('accounts-files');
    await page.setViewportSize({ width: 620, height: 420 });
    assert(await content.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.goto(origin + '/?window=settings&lang=' + lang + '&multi&preview#accounts');
    await details.nth(1).click();
    await page.getByRole('tabpanel').waitFor();
    for (const width of [620, 1220]) {
      await page.setViewportSize({ width, height: 620 });
      const cards = page.getByRole('article');
      assert.equal(await cards.count(), 2);
      assert(
        await cards.evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)),
        lang + ' account overflow ' + width,
      );
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  // Keep links in earlier READMEs working without touching IMG during previews.
  if (folder === resolve('docs/images')) {
    await mkdir(resolve('IMG'), { recursive: true });
    for (const [index, name] of [
      'dashboard-light-zh',
      'compact-main-zh',
      'dashboard-light-en',
      'compact-main-en',
    ].entries()) {
      await copyFile(resolve(folder, name + '.png'), resolve('IMG', index + 1 + '.png'));
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
