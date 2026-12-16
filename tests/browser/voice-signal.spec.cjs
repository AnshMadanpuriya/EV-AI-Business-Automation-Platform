const { test, expect } = require('@playwright/test');
for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) test(`waveform moves and pauses at ${viewport.width}px without microphone access`, async ({ page }, info) => {
  await page.setViewportSize(viewport); await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/'); const signal = page.locator('.voice-signal'); await signal.scrollIntoViewIfNeeded();
  await expect(signal).toHaveAttribute('data-running', 'true');
  const bar = signal.locator('i').first();
  await expect.poll(() => bar.evaluate(el => el.getAnimations().some(animation => animation.playState === 'running'))).toBe(true);
  const first = await bar.evaluate(el => getComputedStyle(el).transform);
  await expect.poll(() => bar.evaluate(el => getComputedStyle(el).transform)).not.toBe(first);
  await page.screenshot({ path: info.outputPath('voice-preview.png') });
  await signal.getByRole('button', { name: 'Pause signal' }).click(); await expect(signal).toHaveAttribute('data-running', 'false');
  await expect.poll(() => bar.evaluate(el => el.getAnimations().some(animation => animation.playState === 'running'))).toBe(false);
  expect(await signal.evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('reduced-motion waveform is static until explicitly enabled, including after navigating away', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/');
  const signal = page.locator('.voice-signal'); await signal.scrollIntoViewIfNeeded();
  await expect(signal).toHaveAttribute('data-running', 'false');
  await signal.getByRole('button', { name: 'Animate signal' }).click(); await expect(signal).toHaveAttribute('data-running', 'true');
  await expect.poll(() => signal.locator('i').first().evaluate(el => el.getAnimations().some(a => a.playState === 'running'))).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0)); await expect(signal).toHaveAttribute('data-running', 'false');
});
