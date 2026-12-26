const {
  test,
  expect
} = require('@playwright/test');
for (const width of [390, 1366]) test(`voice-origin pending booking reaches a separate dashboard filter at ${width}px`, async ({
  page,
  request
}, info) => {
  const capability = await request.post('/api/voice/session', {
    data: {}
  });
  expect(capability.status()).toBe(200);
  const {
    token
  } = await capability.json();
  const body = {
    name: `Voice QA ${width}`,
    email: `voice-${width}@example.com`,
    phone: width === 390 ? '9876543241' : '9876543242',
    vehicle: 'Nexon EV',
    date: new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10),
    timeSlot: '11:00 AM',
    city: 'Indore',
    pincode: '452001',
    customerConfirmed: true,
    consent: {
      privacyAccepted: true,
      emailUpdates: false
    },
    conversationId: `conv_browser_${width}_qa`
  };
  const response = await request.post('/api/voice/website-bookings', {
    headers: {
      'X-EV-Voice-Session': token
    },
    data: body
  });
  expect(response.status()).toBe(201);
  const receipt = await response.json();
  expect(receipt.booking.status).toBe('pending');
  const retry = await request.post('/api/voice/website-bookings', {
    headers: {
      'X-EV-Voice-Session': token
    },
    data: body
  });
  expect((await retry.json()).booking.bookingCode).toBe(receipt.booking.bookingCode);
  await page.setViewportSize({
    width,
    height: 900
  });
  await page.goto('/qa-session/manager');
  await expect(page).toHaveURL(/dashboard/);
  await page.goto('/dashboard/bookings');
  const filter = page.getByRole('group', {
    name: 'Booking source'
  });
  await filter.getByRole('button', {
    name: 'ElevenLabs voice',
    exact: true
  }).click();
  await expect(page.getByText(receipt.booking.bookingCode, {
    exact: true
  })).toBeVisible();
  await expect(filter.getByRole('button', {
    name: 'ElevenLabs voice',
    exact: true
  })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({
    path: info.outputPath('voice-dashboard.png')
  });
  await filter.getByRole('button', {
    name: 'Website form',
    exact: true
  }).click();
  await expect(page.getByText(receipt.booking.bookingCode, {
    exact: true
  })).toHaveCount(0);
});
