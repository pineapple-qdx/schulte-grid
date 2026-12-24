/* 可选浏览器验收，需要另装 Playwright。用法见 README。 */
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const browserTypes = require('playwright');
const baseURL = process.env.GAME_URL || pathToFileURL(path.resolve(__dirname, '../index.html')).href;

async function run() {
  const engine = process.env.GAME_BROWSER || 'chromium';
  const mobile = process.env.GAME_MOBILE === '1';
  const channel = ['chrome', 'msedge'].includes(engine) ? engine : undefined;
  const browser = await browserTypes[channel ? 'chromium' : engine].launch({ headless: true, channel });
  const errors = [];
  let hits = 0;
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 375, height: 667 } : { width: 1280, height: 720 },
      hasTouch: mobile,
      isMobile: mobile && engine !== 'firefox',
      locale: 'zh-CN',
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(4000);
    page.on('pageerror', (error) => errors.push(error.message));
    const value = (selector) => page.locator(selector).textContent();
    const doAction = async (selector) => {
      const item = page.locator(selector);
      return mobile ? item.tap() : item.click();
    };
    const act = (name) => doAction('[data-action="' + name + '"]:visible');
    const tap = (n) => doAction('[data-number="' + n + '"]');
    const state = () => page.locator('#stage').getAttribute('data-state');
    await page.goto(baseURL);
    assert.equal(await value('#level'), '1');
    assert.equal(await state(), 'ready');
    // 浏览器要求减少动效时，雪花保持静止。开关不应改变棋盘或用时。
    const snow = page.locator('#flurry');
    const firstFlake = snow.locator('i').first();
    assert.equal(await firstFlake.evaluate((el) => getComputedStyle(el).animationName), 'none');
    const firstGrid = await page.locator('.tile').allTextContents();
    await act('snow');
    assert.equal(await snow.isVisible(), false);
    assert.deepEqual(await page.locator('.tile').allTextContents(), firstGrid);
    await page.reload();
    assert.equal(await page.locator('#snow-button').getAttribute('aria-pressed'), 'false');
    await act('snow');
    assert.equal(await snow.isVisible(), true);
    const permutation = () =>
      page.locator('.tile').evaluateAll((items) => items.map((el) => Number(el.dataset.number)));
    const initial = await permutation();
    await act('shuffle');
    assert.notDeepEqual(await permutation(), initial);
    await tap(3);
    await page.waitForTimeout(105);
    assert.equal(await value('#digits'), '00:00.00');
    assert.equal(await value('#hits'), '0');
    for (let id = 1; id <= 15; id++) {
      const size = Math.floor((id - 1) / 3) + 3;
      const mode = (id - 1) % 3;
      const count = size * size;
      assert.equal(await value('#level'), String(id));
      assert.equal(await value('#last'), String(count));
      assert.equal(await value('#next'), '1');
      assert.equal(await state(), 'ready');
      const grid = await permutation();
      assert.deepEqual(
        grid.slice().sort((a, b) => a - b),
        Array.from({ length: count }, (_, i) => i + 1)
      );
      assert.equal(await page.locator('#board').getAttribute('data-mode'), String(mode));
      await tap(1);
      hits++;
      assert.equal(await value('#next'), '2');
      assert.equal(await state(), 'running');
      const opacity = await page
        .locator('[data-number="1"] span')
        .evaluate((element) => +getComputedStyle(element).opacity);
      if (mode === 1) assert.ok(opacity > 0 && opacity < 1);
      else assert.equal(opacity, mode === 0 ? 0 : 1);
      if (id === 1) {
        assert.ok(await snow.evaluate((el) => el.classList.contains('still')));
        await tap(4);
        assert.equal(await value('#next'), '2');
        await page.waitForTimeout(90);
        await act('pause');
        assert.equal(await state(), 'paused');
        assert.equal(await snow.evaluate((el) => el.classList.contains('still')), false);
        const paused = await value('#digits');
        assert.notEqual(paused, '00:00.00');
        await page.waitForTimeout(170);
        assert.equal(await value('#digits'), paused);
        assert.equal(await page.locator('#board').isVisible(), false);
        await act('resume');
        assert.equal(await state(), 'running');
        assert.equal(await value('#next'), '2');
      }
      for (let n = 2; n <= count; n++) {
        await tap(n);
        hits++;
      }
      assert.equal(await state(), 'finished');
      assert.equal(await value('#dialog-title'), '第 ' + id + ' 关完成！');
      assert.equal(await value('.result-time'), await value('#digits'));
      assert.notEqual(await value('.result-time'), '00:00.00');
      if (id < 15) {
        assert.match(await value('.recommend'), new RegExp('第 ' + (id + 1) + ' 关'));
        await act('next');
      } else {
        assert.equal(await page.locator('[data-action="next"]').count(), 0);
        await act('first');
      }
    }
    assert.equal(hits, 405);
    await page.reload();
    await act('history');
    assert.equal(await page.locator('.record-row').count(), 15);
    await page.locator('#record-filter').selectOption('13');
    assert.equal(await page.locator('.record-row').count(), 1);
    assert.match(await value('.record-title'), /第 13 关/);
    await act('close');
    await act('choose');
    assert.equal(await page.locator('.level').count(), 15);
    assert.equal(await page.locator('.level .icon').count(), 15);
    await doAction('[data-id="15"]');
    assert.equal(await value('#level'), '15');
    await act('history');
    await act('clear');
    await doAction('.duo [data-action="dismiss"]');
    assert.equal(await page.locator('.record-row').count(), 15);
    await act('clear');
    await act('confirm-clear');
    assert.equal(await page.locator('.record-row').count(), 0);
    await act('close');
    assert.deepEqual(errors, []);
    console.log(
      engine,
      mobile ? 'touch' : 'mouse',
      '✓ 15 levels, 405 hits, 3 hint modes, pause, restore, saved times, filters and clear'
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
