const { test, expect } = require("@playwright/test");
const { normaliseStation } = require("../../backend/services/chargingStations");
const cities = [
  { name: "Indore", lat: 22.7196, lon: 75.8577 },
  { name: "Delhi", lat: 28.6139, lon: 77.209 },
];
// Synthetic records for deterministic UI tests. Never used by the application/provider adapter.
const rows = [
  {
    ID: 901,
    AddressInfo: {
      Title: "QA · Central charger",
      AddressLine1: "Synthetic test address",
      Latitude: 22.72,
      Longitude: 75.86,
      Country: { ISOCode: "IN" },
    },
    OperatorInfo: { Title: "QA Network", WebsiteURL: "https://example.com" },
    Connections: [
      {
        ID: 1,
        ConnectionType: { Title: "CCS (Type 2)" },
        CurrentTypeID: 30,
        PowerKW: 50,
      },
      {
        ID: 2,
        ConnectionType: { Title: "Type 2 (Socket Only)" },
        CurrentTypeID: 10,
        PowerKW: 7.2,
      },
    ],
    NumberOfPoints: 2,
    StatusType: { IsOperational: true },
    DateLastVerified: "2026-01-01",
    DataProvider: {
      Title: "Synthetic QA fixture",
      License: "Test fixture only",
    },
  },
  {
    ID: 902,
    AddressInfo: {
      Title: "QA · North charger",
      AddressLine1: "Synthetic test address",
      Latitude: 22.735,
      Longitude: 75.88,
      Country: { ISOCode: "IN" },
    },
    Connections: [
      {
        ID: 3,
        ConnectionType: { Title: "CCS (Type 2)" },
        CurrentTypeID: 30,
        PowerKW: 150,
      },
    ],
    StatusType: { IsOperational: false },
    DataProvider: {
      Title: "Synthetic QA fixture",
      License: "Test fixture only",
    },
  },
  {
    ID: 903,
    AddressInfo: {
      Title: "QA · Unspecified charger",
      Latitude: 22.712,
      Longitude: 75.851,
      Country: { ISOCode: "IN" },
    },
    Connections: [],
    DataProvider: {
      Title: "Synthetic QA fixture",
      License: "Test fixture only",
    },
  },
];
const stations = rows.map((row, i) => ({
  ...normaliseStation(row),
  distanceKm: i + 1,
}));
const payload = {
  success: true,
  mode: "native",
  stations,
  fetchedAt: "2026-01-01T00:00:00.000Z",
  liveAvailability: false,
  stale: false,
};
const json = (route, data, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
async function native(page) {
  await page.route("**/api/charging/config", (route) =>
    json(route, { success: true, mode: "native", cities }),
  );
  await page.route("**/api/charging/stations?*", (route) =>
    json(route, payload),
  );
  await page.goto("/");
  await page.locator("#charging-stations").scrollIntoViewIfNeeded();
  await expect(page.locator(".charging-leaflet")).toBeVisible();
}
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    route.request().url().startsWith("http://127.0.0.1:5099")
      ? route.continue()
      : route.abort(),
  );
});
for (const [width, height] of [
  [320, 740],
  [390, 844],
  [768, 1024],
  [1366, 768],
])
  test(
    "charging map list and estimator fit " + width + "px",
    async ({ page }, info) => {
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width, height });
      await native(page);
      const map = await page.locator(".charging-map-panel").boundingBox();
      expect(map.width).toBeLessThanOrEqual(width);
      expect(map.x).toBeGreaterThanOrEqual(0);
      if (width <= 600) {
        await page.getByRole("button", { name: "List", exact: true }).click();
        await expect(page.locator(".charging-list")).toBeVisible();
        await expect(page.locator(".charging-map-panel")).toBeHidden();
      }
      await page
        .getByRole("button", { name: /QA · Unspecified charger/ })
        .click();
      await expect(
        page.getByRole("article", { name: "Selected station details" }),
      ).toContainText("No connector specifications reported");
      await page.getByRole("button", { name: /QA · Central charger/ }).click();
      const detail = page.getByRole("article", {
        name: "Selected station details",
      });
      await expect(detail).toContainText("50 kW");
      await expect(detail).toContainText("Confirm with operator");
      await expect(
        detail.getByRole("link", { name: "Get directions" }),
      ).toHaveAttribute("href", /destination=22.72%2C75.86/);
      await expect(page.locator(".charging-time-result")).toContainText(
        "34 min – 44 min",
      );
      await page.getByLabel("Battery capacity (kWh)").fill("60");
      await expect(page.locator(".charging-time-result")).toContainText(
        "36.0 kWh",
      );
      await page.getByLabel("To (%)").fill("10");
      await expect(
        page.locator('.charging-estimator [role="alert"]'),
      ).toContainText("target charge higher");
      await page.getByLabel("To (%)").fill("80");
      if (width <= 600)
        await page.getByRole("button", { name: "Map", exact: true }).click();
      await page.locator(".charging-workspace").scrollIntoViewIfNeeded();
      await expect(page.locator(".charging-pin.is-selected")).toBeInViewport({ratio:0.9});
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        )
        .toBe(true);
      await page.screenshot({ path: info.outputPath("charging-map.png") });
      expect(errors).toEqual([]);
    },
  );
test("matching connector and power filters cannot borrow another sockets power", async ({
  page,
}) => {
  await native(page);
  await page.getByLabel("Connector", { exact: true }).selectOption("Type 2");
  await page.getByLabel("Power", { exact: true }).selectOption("50");
  await expect(page.locator(".charging-empty")).toContainText(
    "No matching stations reported",
  );
  await expect(page.locator(".charging-pin")).toHaveCount(0);
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.locator(".charging-pin")).toHaveCount(3);
  await page.getByLabel("Hide reported unavailable").check();
  await expect(page.locator(".charging-pin")).toHaveCount(2);
});
test("provider outage clears old pins, supports retry and labels dated fallback data", async ({
  page,
}) => {
  await native(page);
  await page.route("**/api/charging/stations?*", (route) =>
    json(route, { success: false, message: "Provider unavailable" }, 503),
  );
  await page.getByLabel("Search radius").selectOption("50");
  await expect(page.getByRole("alert")).toContainText("Provider unavailable");
  await expect(page.locator(".charging-pin")).toHaveCount(0);
  await page.route("**/api/charging/stations?*", (route) =>
    json(route, {
      ...payload,
      stale: true,
      notice:
        "Showing saved station information. The provider could not be refreshed.",
    }),
  );
  await page.getByRole("button", { name: "Retry station list" }).click();
  await expect(page.locator(".charging-notice")).toContainText(
    "Showing saved station information",
  );
  await expect(page.locator(".charging-pin")).toHaveCount(3);
});
test("PIN search runs only after submit and lets the customer choose the matching location", async ({
  page,
}) => {
  await native(page);
  let queries = 0;
  await page.route("**/api/charging/locations?*", (route) => {
    queries++;
    return json(route, {
      locations: [
        { name: "QA PIN 452001", lat: 22.7, lon: 75.8 },
        { name: "QA second locality", lat: 22.71, lon: 75.81 },
      ],
    });
  });
  await page.getByLabel("City or PIN code", { exact: true }).fill("452001");
  expect(queries).toBe(0);
  await page.getByRole("button", { name: "Find chargers" }).click();
  await page
    .getByRole("button", { name: "QA PIN 452001", exact: true })
    .click();
  await expect(page.locator(".charging-workspace-heading")).toContainText(
    "QA PIN 452001",
  );
  expect(queries).toBe(1);
});
test("default no-key route embeds the supported real provider and removes the public subscription flow", async ({
  page,
}) => {
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/subscribe/growth_monthly");
  await expect(page).toHaveURL(/\/#charging-stations$/);
  await expect(
    page.locator('iframe[title="Open Charge Map charging stations in India"], .charging-provider-unavailable'),
  ).toBeVisible();
  await expect(page.locator("#pricing")).toHaveCount(0);
  await expect(page.getByText("Payments opening soon")).toHaveCount(0);
  expect(
    requests.some(
      (u) =>
        u.includes("/payments/plans") || u.includes("checkout.razorpay.com"),
    ),
  ).toBe(false);
  const csp = (await page.request.get("/api/charging/config")).headers()[
    "content-security-policy"
  ];
  expect(csp).toContain("https://map.openchargemap.io");
  expect(requests.some((u) => /\/ChargingMap-.*\.js/.test(u))).toBe(false);
});

test('no-WebGL browser keeps city search and charging planning usable',async({page})=>{
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return /^webgl/.test(kind)?null:original.call(this,kind,...args);};});
 await page.goto('/#charging-stations');
 await expect(page.locator('.charging-provider-unavailable')).toContainText('Interactive map unavailable');
 await expect(page.getByRole('link',{name:'Search stations in Maps'})).toHaveAttribute('href',/google.com\/maps\/search/);
 await expect(page.locator('.charging-time-result')).toBeVisible();
});
