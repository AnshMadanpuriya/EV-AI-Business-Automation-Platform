const {
  test
} = require("node:test");
const assert = require("node:assert/strict");
const {
  createChargingFinder,
  normaliseIndiaStation
} = require("../services/chargingCoverage");
const POINT = {
  lat: 22.7196,
  lon: 75.8577,
  radius: 20
};
const raw = (id = "one", patch = {}) => ({
  id: `evs_${id}`,
  operator: "QA network",
  address: "Test address, Indore",
  city: "Indore",
  latitude: 22.72,
  longitude: 75.86,
  location_quality: "ok",
  vehicle_classes: ["car"],
  chargers: [{
    count: 1,
    charger_kw: 10,
    guns: [{
      standard: "BHARAT_AC001",
      kw: 3.3
    }, {
      standard: "BHARAT_AC001",
      kw: 3.3
    }, {
      standard: "BHARAT_AC001",
      kw: 3.3
    }]
  }],
  total_connectors: 3,
  ...patch
});
const reply = (rows, page = 1, pages = 1) => ({
  ok: true,
  headers: new Headers(),
  text: async () => JSON.stringify({
    success: true,
    data: rows,
    meta: {
      page,
      total_pages: pages,
      total_found: rows.length,
      attribution: "BEE attributed fixture",
      source: {
        url: "https://beeindia.gov.in/test.pdf"
      }
    }
  })
});
const base = {
  config: () => ({
    mode: "native"
  }),
  geocode: async () => [],
  stations: async () => ({
    success: true,
    mode: "native",
    stations: [],
    dataMode: "snapshot",
    stale: false,
    truncated: false,
    liveAvailability: false
  })
};
test("broader records retain date and per-gun power, without inventing status or a total-power rating", () => {
  const s = normaliseIndiaStation(raw());
  assert.equal(s.connections.length, 1);
  assert.equal(s.connections[0].powerKw, 3.3);
  assert.equal(s.connections[0].count, 3);
  assert.equal(s.status, "unknown");
  assert.equal(s.availability, null);
  assert.equal(s.lastVerifiedAt, null);
  assert.match(s.listedAt, /2025-10-26/);
  assert.match(s.sourceUrl, /evs_one$/);
  assert.deepEqual(s.vehicleClasses, ["car"]);
});
test("suspect pins and malformed coordinates are rejected, unreadable addresses disclosed", () => {
  for (const patch of [{
    location_quality: "suspect"
  }, {
    latitude: 0
  }, {
    longitude: Infinity
  }, {
    latitude: "22.72"
  }, {
    id: "../../../file"
  }]) assert.equal(normaliseIndiaStation(raw("x", patch)), null);
  const s = normaliseIndiaStation(raw("x", {
    address: "broken\u0003PDF"
  }));
  assert.equal(s.addressUnclear, true);
  assert.match(s.address, /confirmation/);
  assert.doesNotMatch(s.address, /broken/);
  const unknown = normaliseIndiaStation(raw("x", {
    chargers: [{
      guns: [{
        standard: "invented",
        kw: 1000
      }]
    }]
  }));
  assert.deepEqual(unknown.connections, []);
});
test("keyless India search pages, deduplicates IDs, validates radius and coalesces concurrent requests", async () => {
  let calls = 0;
  const service = createChargingFinder({
    env: {},
    baseService: base,
    fetchImpl: async (url, opts) => {
      calls++;
      const u = new URL(url);
      assert.equal(u.hostname, "ev-charging-stations-api.vercel.app");
      assert.equal(u.searchParams.get("limit"), "100");
      assert.equal(opts.headers.Authorization, undefined);
      return Number(u.searchParams.get("page")) === 1 ? reply([raw("one"), raw("one")], 1, 2) : reply([raw("two"), raw("far", {
        latitude: 28.6,
        longitude: 77.2
      })], 2, 2);
    }
  });
  const [a, b] = await Promise.all([service.stations(POINT), service.stations(POINT)]);
  assert.equal(calls, 2);
  assert.equal(a.stations.length, 2);
  assert.deepEqual(a, b);
  assert.equal(a.dataMode, "combined");
  assert.equal(a.liveAvailability, false);
  assert.match(a.coverageNotice, /2025/);
  assert.equal(a.coverage[0].attribution, "BEE attributed fixture");
  await service.stations(POINT);
  assert.equal(calls, 2);
});
test("provider failure retains dated base records, throttles retries and never calls a stale response live", async () => {
  let calls = 0,
    clock = 1000000,
    fail = false;
  const service = createChargingFinder({
    env: {},
    baseService: base,
    now: () => clock,
    fetchImpl: async () => {
      calls++;
      if (fail) throw Error("private-token-not-for-client");
      return reply([raw()]);
    }
  });
  await service.stations(POINT);
  clock += 3600001;
  fail = true;
  const stale = await service.stations(POINT);
  assert.equal(stale.coverage[0].stale, true);
  assert.equal(stale.stale, true);
  assert.equal(stale.liveAvailability, false);
  await service.stations(POINT);
  assert.equal(calls, 2);
  clock += 24 * 3600000;
  const expired = await service.stations(POINT);
  assert.equal(expired.dataMode, "snapshot");
  assert.match(expired.coverageNotice, /could not refresh/);
  assert.doesNotMatch(JSON.stringify(expired), /private-token/);
});
test("malformed, oversized and partial paginated feeds never present a successful complete result", async () => {
  for (const response of [{
    ok: false
  }, {
    ok: true,
    headers: new Headers({
      "content-length": "2000000"
    })
  }, {
    ok: true,
    headers: new Headers(),
    text: async () => '{"data":[]}'
  }, reply([raw()], 2, 1)]) {
    const s = createChargingFinder({
      env: {},
      baseService: base,
      fetchImpl: async () => response
    });
    const out = await s.stations(POINT);
    assert.equal(out.dataMode, "snapshot");
    assert.equal(out.stations.length, 0);
    assert.match(out.coverageNotice, /incomplete/);
  }
  let calls = 0;
  const s = createChargingFinder({
    env: {},
    baseService: base,
    fetchImpl: async () => {
      if (++calls === 2) throw Error("page2down");
      return reply([raw()], 1, 2);
    }
  });
  const out = await s.stations(POINT);
  assert.equal(out.dataMode, "snapshot");
  assert.equal(out.stations.length, 0);
});
test("five-page cap and fresh empty coverage are honest, and operators can disable the extra provider", async () => {
  let calls = 0;
  const s = createChargingFinder({
    env: {},
    baseService: base,
    fetchImpl: async url => {
      calls++;
      const p = Number(new URL(url).searchParams.get("page"));
      return reply([raw(String(p))], p, 9);
    }
  });
  const out = await s.stations(POINT);
  assert.equal(calls, 5);
  assert.equal(out.truncated, true);
  const empty = createChargingFinder({
    env: {},
    baseService: base,
    fetchImpl: async () => reply([], 1, 0)
  });
  assert.equal((await empty.stations(POINT)).stations.length, 0);
  const disabled = createChargingFinder({
    env: {
      CHARGING_INDIA_DIRECTORY_ENABLED: "false"
    },
    baseService: base,
    fetchImpl: async () => {
      throw Error("must not call");
    }
  });
  assert.equal((await disabled.stations(POINT)).dataMode, "snapshot");
});

test("one malformed connector cannot discard the other valid station specifications",()=>{
  const s=normaliseIndiaStation(raw("mixed",{chargers:[null,{}, {guns:[null,{}, {standard:"__proto__",kw:100}]}, {count:1,guns:[{standard:"CCS2",kw:50}]}]}));
  assert.equal(s.connections.length,1);assert.equal(s.connections[0].label,"CCS2");assert.equal(s.connections[0].powerKw,50);
});
