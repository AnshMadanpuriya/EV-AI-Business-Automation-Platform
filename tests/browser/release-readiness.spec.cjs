const { test, expect } = require("@playwright/test");
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    route.request().url().startsWith("http://127.0.0.1:5099")
      ? route.continue()
      : route.abort(),
  );
});
async function owner(page) {
  await page.goto("/login");
  await page
    .getByLabel("Email Address *", { exact: true })
    .fill("browser@example.com");
  await page.getByLabel("Password *", { exact: true }).fill("BrowserTest2026!");
  await page
    .locator("form")
    .getByRole("button", { name: /Sign In/ })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
for (const width of [390, 1366])
  test(`customer copy and EMI validation remain usable at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator("footer")).not.toContainText(
      /MongoDB|Node\.js|ElevenLabs|n8n|React \+/i,
    );
    await page.getByRole("button", { name: "Open EV AI chatbot" }).click();
    await expect(page.locator(".ev-chat-window")).not.toContainText(
      /Mistral|Python|\bRAG\b|Google Sheets/,
    );
    await page.getByRole("button", { name: "Close chatbot" }).click();
    await page.locator("#calculator").scrollIntoViewIfNeeded();
    await page.getByLabel("EV on-road price", { exact: true }).fill("1000000");
    await page.getByLabel("Down payment", { exact: true }).fill("1000001");
    await page
      .locator("#calculator")
      .getByRole("button", { name: /Calculate/ })
      .click();
    await expect(page.locator("#calculator [role=alert]")).toContainText(
      "down payment within that price",
    );
    await page.getByLabel("Down payment", { exact: true }).fill("200000");
    await page.getByLabel("Annual interest rate", { exact: true }).fill("0");
    await page
      .locator("#calculator")
      .getByRole("button", { name: /Calculate/ })
      .click();
    await expect(page.locator("#calculator [role=alert]")).toHaveCount(0);
    await expect(page.locator("#calculator")).toContainText("13,333");
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath("calculator-reviewed.png") });
  });
test("older mobile AbortSignal implementations can search and sign in", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, "timeout", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(AbortSignal, "any", {
      configurable: true,
      value: undefined,
    });
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .locator("#ev-explorer")
    .getByRole("button", { name: /Tata/ })
    .click();
  await expect(
    page.getByRole("button", { name: /Book Test Drive/ }).first(),
  ).toBeVisible();
  await owner(page);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Owner Command Centre", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("a slow earlier lead search cannot replace the latest search results", async ({
  page,
}) => {
  await owner(page);
  let slow;
  const lead = (name) => ({
    _id: name,
    name,
    email: name.toLowerCase() + "@example.com",
    phone: "9876543200",
    score: 30,
    temperature: "cold",
    status: "new",
    source: "form",
    interest: "general",
    createdAt: new Date().toISOString(),
    consent: {},
  });
  await page.route("**/api/leads?*", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("search");
    if (q === "Alpha") {
      slow = route;
      return;
    }
    await route.fulfill({
      json: {
        success: true,
        leads: q === "Beta" ? [lead("Beta Customer")] : [],
        total: q === "Beta" ? 1 : 0,
      },
    });
  });
  await page.goto("/dashboard/leads");
  const search = page.getByPlaceholder("Name, contact or vehicle…");
  await search.fill("Alpha");
  await expect.poll(() => Boolean(slow)).toBe(true);
  await search.fill("Beta");
  await expect(page.getByText("Beta Customer", { exact: true })).toBeVisible();
  const oldResponse = page.waitForResponse(r => r.url().includes('/api/leads?') && new URL(r.url()).searchParams.get('search') === 'Alpha');
  await slow.fulfill({
    json: { success: true, leads: [lead("Alpha Customer")], total: 1 },
  });
  await (await oldResponse).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.getByText("Beta Customer", { exact: true })).toBeVisible();
  await expect(page.getByText("Alpha Customer", { exact: true })).toHaveCount(
    0,
  );
});
