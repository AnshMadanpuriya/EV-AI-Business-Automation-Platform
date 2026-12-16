const { test, expect } = require('@playwright/test');
const nextDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const login = async (page, viewer = false) => {
  await page.goto('/login');
  await page.locator('input[type=email]').fill(viewer ? 'browser-viewer@example.com' : 'browser@example.com');
  await page.locator('input[type=password]').fill(viewer ? 'ViewerTest2026!' : 'BrowserTest2026!');
  await page.locator('form').getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL('**/dashboard');
};

test.beforeEach(async ({ page }) => {
  // No external messages, paid AI calls, fonts or provider scripts during browser tests.
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:5099') ? route.continue() : route.abort());
});
for (const width of [320, 360, 390, 768, 1366]) {
  test(`landing, navigation and booking fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const id of ['features', 'voice-agent', 'calculator', 'charging-stations', 'ev-explorer', 'contact']) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
    if (width < 900) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.locator('.landing-mobile-menu').getByRole('button', { name: 'contact', exact: true }).click();
      await expect(page.locator('.landing-mobile-menu')).toHaveCount(0);
    }
    await page.locator('#ev-explorer').getByRole('button', { name: /Tata/ }).click();
    await page.getByRole('button', { name: /Book Test Drive/i }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close booking form' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('contact form stores real data and shows server failure without success', async ({ page }) => {
  await page.goto('/');
  const contact = page.locator('#contact');
  await contact.getByRole('textbox', { name: 'Full name', exact: true }).fill('Browser Contact');
  await contact.getByRole('textbox', { name: 'Email address', exact: true }).fill('browser-contact@example.com');
  await contact.getByRole('textbox', { name: 'Message', exact: true }).fill('Please contact me about a dealership demo');
  await page.route('**/api/enquiry', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Test database unavailable' }) }));
  await contact.getByRole('button', { name: /Send Message/ }).click();
  await expect(contact.getByText('Test database unavailable')).toBeVisible();
  await expect(contact.getByText('Message Sent Successfully!')).toHaveCount(0);
  await page.unroute('**/api/enquiry');
  await contact.getByRole('button', { name: /Send Message/ }).click();
  await expect(contact.getByText('Message Sent Successfully!')).toBeVisible();
});

test('mobile customer completes booking, gets a receipt and can close it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#ev-explorer').getByRole('button', { name: /Tata/ }).click();
  await page.getByRole('button', { name: /Book Test Drive/i }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Full name').fill('Mobile Customer');
  await dialog.getByLabel('Phone number').fill('9876543299');
  await dialog.getByLabel('Email address').fill('mobile@example.com');
  await dialog.getByLabel('Preferred date').fill(nextDate);
  await dialog.getByLabel('Preferred time').selectOption('11:00 AM');
  await dialog.getByLabel('City', { exact: false }).fill('Indore');
  await dialog.getByLabel('PIN code').fill('452001');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: /Submit|Send|Request/i }).click();
  await expect(dialog.getByRole('heading', { name: 'Test-drive request received' })).toBeVisible();
  await expect(dialog.getByText(/TEV-/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
});

test('mobile chatbot uses local service and keeps a single session', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open EV AI chatbot' }).click();
  const chat = page.locator('.ev-chat-window');
  await chat.locator('textarea').fill('How do I charge an EV?');
  await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(2);
  const box = await chat.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(360);
  await chat.locator('textarea').fill('Tell me about battery care');
  await chat.locator('textarea').press('Enter');
  await expect(chat.locator('.ev-message-row.assistant')).toHaveCount(3);
});

for (const width of [360, 1366]) {
  test(`owner dashboard works at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page);
    for (const [route, heading] of [['/dashboard', 'Owner Command Centre'], ['/dashboard/leads', 'Lead Priority Queue'], ['/dashboard/bookings', 'Test-drive Operations'], ['/dashboard/conversations', 'Conversations'], ['/dashboard/analytics', 'Live Analytics']]) {
      await page.goto(route);
      await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open dashboard menu' }).click();
      await expect(page.getByRole('button', { name: 'Close dashboard menu' })).toBeVisible();
      await page.getByRole('button', { name: 'Close dashboard menu' }).click();
    }
  });
}

test('cached corrupt user cannot grant dashboard access while backend is offline', async ({ page }) => {
  await page.goto('/login');
  await page.evaluate(() => { localStorage.setItem('ev_user', '{invalid-json'); localStorage.setItem('ev_token', 'made-up'); });
  await page.route('**/api/auth/me', route => route.abort());
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ev_token'))).toBeNull();
});
test('trusted viewer can read the CRM but cannot manage records', async ({ page }) => {
  await login(page, true); await page.goto('/dashboard/leads');
  await expect(page.getByRole('heading', { name: 'Lead Priority Queue' })).toBeVisible();
  await expect(page.getByRole('button', {name:'Qualify lead',exact:true})).toBeDisabled();
});
test('reduced motion preserves requested slide rotation without loading dashboard charts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/');
  const active = page.locator('.premium-hero__nav [aria-current="true"]');
  const initial = await active.getAttribute('aria-label');
  await expect.poll(() => active.getAttribute('aria-label'), {timeout:5000}).not.toBe(initial);
  await expect(page.getByRole('button', {name:'Talk to EVA'})).toHaveCount(1);
  expect(requests.some(url => url.includes('/DashboardPage-'))).toBe(false);
});
