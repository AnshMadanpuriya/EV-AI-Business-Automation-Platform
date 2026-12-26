const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createChargingService,
  normaliseStation,
  parseSearch,
  externalUrl,
} = require("../services/chargingStations");
const { createChargingRouter } = require("../routes/charging");
const express = require("express");
const POINT = { lat: 22.7196, lon: 75.8577, radius: 20 };
function row(overrides = {}) {
  return {
    ID: 101,
    AddressInfo: {
      Title: "Fixture charger",
      Latitude: 22.72,
      Longitude: 75.86,
      Country: { ISOCode: "IN" },
      AddressLine1: "Test road",
      RelatedURL: "javascript:alert(1)",
    },
    Connections: [
      {
        ID: 1,
        ConnectionType: { Title: "CCS (Type 2)" },
        CurrentTypeID: 30,
        PowerKW: 50,
        Quantity: 2,
      },
    ],
    NumberOfPoints: 2,
    StatusType: { IsOperational: true },
    DateLastVerified: "2025-01-01",
    ...overrides,
  };
}
const response = (data) => ({
  ok: true,
  headers: new Headers(),
  text: async () => JSON.stringify(data),
});
test("normalizer keeps provenance and never invents live slots, hours, tariff or uptime", () => {
  const s = normaliseStation(row());
  assert.equal(s.status, "reported-operational");
  for (const k of [
    "availability",
    "uptimePercent",
    "hours",
    "tariff",
    "website",
  ])
    assert.equal(s[k], null);
  assert.equal(s.connections[0].powerKw, 50);
  assert.equal(s.connections[0].mode, "DC");
  assert.match(s.sourceUrl, /101$/);
  assert.equal(s.lastVerifiedAt, "2025-01-01T00:00:00.000Z");
});
test("bad and foreign coordinates and missing records cannot create pins", () => {
  for (const bad of [
    null,
    {},
    row({ ID: "not numeric" }),
    row({ AddressInfo: { Latitude: 0, Longitude: 0 } }),
    row({
      AddressInfo: {
        Latitude: 22.7,
        Longitude: 75.8,
        Country: { ISOCode: "US" },
      },
    }),
  ])
    assert.equal(normaliseStation(bad), null);
});
test("operational false and missing metadata stay distinct", () => {
  assert.equal(
    normaliseStation(row({ StatusType: { IsOperational: false } })).status,
    "reported-unavailable",
  );
  assert.equal(
    normaliseStation(row({ StatusType: null, DateLastVerified: "invalid" }))
      .status,
    "unknown",
  );
  assert.equal(
    normaliseStation(row({ DateLastVerified: "invalid" })).lastVerifiedAt,
    null,
  );
});
test("unsafe links are rejected", () => {
  for (const v of [
    "javascript:alert(1)",
    "data:text/html,test",
    "https://user:password@example.com",
    null,
  ])
    assert.equal(externalUrl(v), null);
  assert.equal(externalUrl("https://example.com"), "https://example.com/");
});
test("query validation rejects arrays, blank, non-finite, outside bounds and oversized radii", () => {
  for (const q of [
    {},
    { lat: [], lon: "75", radius: "20" },
    { lat: "", lon: "75", radius: "20" },
    { lat: "22", lon: "Infinity", radius: "20" },
    { lat: "90", lon: "75", radius: "20" },
    { lat: "22", lon: "75", radius: "100" },
  ])
    assert.throws(() => parseSearch(q), { status: 400 });
  assert.deepEqual(
    parseSearch({ lat: "22.7196", lon: "75.8577", radius: "20" }),
    POINT,
  );
});
test("no key serves real attributed India records without a provider request", async () => {
  let calls = 0;
  const s = createChargingService({
    env: {},
    fetchImpl: async () => {
      calls++;
    },
  });
  assert.equal(s.config().mode, "native");
  const result = await s.stations(POINT);
  assert.equal(result.dataMode, "snapshot");
  assert.equal(result.fetchedAt, null);
  assert.match(result.snapshotAt, /^2026-04-22/);
  assert.ok(
    result.stations.some(
      (row) => row.id === "ocm-146678" && row.name === "Jawahar Marg",
    ),
  );
  assert.ok(
    result.stations.every(
      (row) => row.license.includes("CC BY 4.0") && row.availability === null,
    ),
  );
  assert.equal(calls, 0);
});
test("native query is India-only, bounded and keeps the key out of the URL and response", async () => {
  let request;
  const service = createChargingService({
    env: { OPENCHARGEMAP_API_KEY: "server-only-test-key" },
    fetchImpl: async (url, opts) => {
      request = { url: new URL(url), opts };
      return response([row(), row()]);
    },
  });
  const out = await service.stations(POINT);
  assert.equal(out.stations.length, 1);
  assert.equal(out.liveAvailability, false);
  assert.equal(request.url.searchParams.get("countrycode"), "IN");
  assert.equal(request.url.searchParams.get("opendata"), "true");
  assert.equal(request.url.searchParams.get("maxresults"), "100");
  assert.equal(request.url.searchParams.has("key"), false);
  assert.equal(request.opts.headers["X-API-Key"], "server-only-test-key");
  assert.equal(JSON.stringify(out).includes("server-only-test-key"), false);
});
test("station queries coalesce and cached requests avoid duplicate provider load", async () => {
  let calls = 0,
    release;
  const s = createChargingService({
    env: { OPENCHARGEMAP_API_KEY: "test" },
    fetchImpl: async () => {
      calls++;
      await new Promise((r) => {
        release = r;
      });
      return response([row()]);
    },
  });
  const a = s.stations(POINT),
    b = s.stations(POINT);
  release();
  await Promise.all([a, b]);
  await s.stations(POINT);
  assert.equal(calls, 1);
});
test("provider outage uses dated cache for a day, then a visibly dated directory fallback", async () => {
  let time = Date.now(),
    fail = false;
  const s = createChargingService({
    env: { OPENCHARGEMAP_API_KEY: "test" },
    now: () => time,
    fetchImpl: async () => {
      if (fail) throw Error("provider outage");
      return response([row()]);
    },
  });
  const fresh = await s.stations(POINT);
  fail = true;
  time += 16 * 60000;
  const stale = await s.stations(POINT);
  assert.equal(stale.stale, true);
  assert.equal(stale.fetchedAt, fresh.fetchedAt);
  time += 24 * 3600000;
  const fallback = await s.stations(POINT);
  assert.equal(fallback.dataMode, "snapshot");
  assert.equal(fallback.stale, true);
  assert.equal(fallback.fetchedAt, null);
  assert.match(fallback.notice, /Provider refresh unavailable/);
});
test("malformed provider payloads use explicitly labeled saved records, never a false fresh empty result", async () => {
  for (const value of [{ stations: [] }, null]) {
    const s = createChargingService({
      env: { OPENCHARGEMAP_API_KEY: "test" },
      fetchImpl: async () => response(value),
    });
    const result = await s.stations(POINT);
    assert.equal(result.dataMode, "snapshot");
    assert.equal(result.stale, true);
    assert.ok(result.stations.length > 0);
    assert.equal(result.fetchedAt, null);
  }
});
test("listed cities do not use a geocoder and invalid searches are rejected", async () => {
  let calls = 0;
  const s = createChargingService({
    env: {},
    fetchImpl: async () => {
      calls++;
    },
  });
  assert.equal((await s.geocode("Indore"))[0].lat, POINT.lat);
  assert.equal((await s.geocode("Bangalore"))[0].name, "Bengaluru");
  assert.equal(calls, 0);
  for (const q of [undefined, [], {}, "", "<script>"])
    await assert.rejects(s.geocode(q), { status: 400 });
});
test("PIN search is India-scoped, attributed, cached and does not send secret API keys", async () => {
  let calls = 0;
  const s = createChargingService({
    env: {},
    fetchImpl: async (url, opts) => {
      calls++;
      assert.equal(url.searchParams.get("countrycodes"), "in");
      assert.equal(url.searchParams.get("q"), "452001, India");
      assert.match(opts.headers["User-Agent"], /EVShowroom/);
      return response([
        {
          lat: "22.7",
          lon: "75.8",
          display_name: "Fixture PIN, India",
          address: { country_code: "in" },
        },
        { lat: "22", lon: "75", address: { country_code: "np" } },
      ]);
    },
  });
  assert.equal((await s.geocode("452001")).length, 1);
  await s.geocode("452001");
  assert.equal(calls, 1);
});
test("HTTP routes validate before provider access and return safe errors without MongoDB", async () => {
  let calls = 0;
  const app = express();
  app.use(
    "/api/charging",
    createChargingRouter({
      config: () => ({ mode: "embedded" }),
      stations: async () => {
        calls++;
        return { success: true, stations: [] };
      },
      geocode: async () => [],
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}/api/charging`;
  try {
    assert.equal((await fetch(base + "/config")).status, 200);
    assert.equal(
      (await fetch(base + "/stations?lat[]=22&lon=75&radius=20")).status,
      400,
    );
    assert.equal(calls, 0);
    assert.equal(
      (await fetch(base + "/stations?lat=22&lon=75&radius=20")).status,
      200,
    );
    assert.equal(calls, 1);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
test("concurrent failed refreshes all receive the same honest stale fallback", async () => {
  let time = Date.now(),
    fail = false,
    release,
    calls = 0;
  const s = createChargingService({
    env: { OPENCHARGEMAP_API_KEY: "test" },
    now: () => time,
    fetchImpl: async () => {
      calls++;
      if (fail) {
        await new Promise((r) => (release = r));
        throw Error("down");
      }
      return response([row()]);
    },
  });
  await s.stations(POINT);
  time += 16 * 60000;
  fail = true;
  const a = s.stations(POINT),
    b = s.stations(POINT);
  release();
  const results = await Promise.all([a, b]);
  assert.equal(calls, 2);
  assert.ok(results.every((r) => r.stale));
});

test("saved India directory is unique, bounded, licensed and honestly dated", () => {
  const snapshot = require("../data/charging-directory.json");
  assert.ok(snapshot.stations.length > 1800);
  assert.equal(
    new Set(snapshot.stations.map((s) => s.id)).size,
    snapshot.stations.length,
  );
  assert.match(snapshot.sourceCommit, /^[0-9a-f]{40}$/);
  assert.ok(
    snapshot.stations.every(
      (s) => s.lat >= 6 && s.lat <= 38 && s.lon >= 68 && s.lon <= 98,
    ),
  );
  assert.ok(
    snapshot.stations.every(
      (s) =>
        s.availability === null && s.uptimePercent === null && s.hours === null,
    ),
  );
  assert.match(snapshot.license, /CC BY 4.0/);
});
test("a valid empty provider search is not replaced by old stations", async () => {
  const service = createChargingService({
    env: { OPENCHARGEMAP_API_KEY: "test" },
    fetchImpl: async () => response([]),
  });
  const result = await service.stations(POINT);
  assert.equal(result.dataMode, "provider");
  assert.deepEqual(result.stations, []);
});

test("unknown provider labels are explicit unreported values", () => {
  const station = normaliseStation(
    row({
      OperatorInfo: { Title: "(Unknown Operator)" },
      Connections: [
        { ConnectionType: { Title: "Unknown" }, PowerKW: 1.100000023841858 },
      ],
    }),
  );
  assert.equal(station.operator, null);
  assert.equal(station.connections[0].label, "Connector not reported");
  assert.equal(station.connections[0].powerKw, 1.1);
});
