"use strict";

// Broader location coverage. A freshly fetched historical directory is not live occupancy.
const {
  createChargingService,
  distanceKm,
  externalUrl
} = require("./chargingStations");
const BASE = "https://ev-charging-stations-api.vercel.app";
const SNAPSHOT = "2025-10-26T00:00:00.000Z";
const SOURCE = "BEE directory via independent India EV API";
const LABELS = {
  CCS2: ["CCS2", "DC"],
  CHADEMO: ["CHAdeMO", "DC"],
  TYPE2_AC: ["Type 2 AC", "AC"],
  BHARAT_AC001: ["Bharat AC001", "AC"],
  BHARAT_DC001: ["Bharat DC001", "DC"],
  LEV_AC: ["LEV AC (2/3 wheeler)", "AC"],
  LEV_DC: ["LEV DC (2/3 wheeler)", "DC"]
};
const clean = (v, n = 300) => typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "";
const number = (v, max = 1000) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? v : null;
function normaliseIndiaStation(raw) {
  if (!raw || !/^evs_[a-zA-Z0-9_]{1,80}$/.test(raw.id || "") || raw.location_quality !== "ok" || typeof raw.latitude !== "number" || typeof raw.longitude !== "number" || !Number.isFinite(raw.latitude) || !Number.isFinite(raw.longitude) || raw.latitude < 6 || raw.latitude > 38 || raw.longitude < 68 || raw.longitude > 98) return null;
  const operator = clean(raw.operator, 120) || null;
  // Some source PDF rows have broken font extraction. Never display that as an address.
  const damaged = /[\u0000-\u0008\u000b-\u001f\ufffd]/.test(raw.address || "");
  const address = damaged ? "" : clean(raw.address, 400);
  const area = clean(raw.city || raw.district, 100);
  const connections = new Map();
  for (const charger of (Array.isArray(raw.chargers) ? raw.chargers : []).slice(0, 30)) {
    if (!charger || typeof charger !== "object") continue;
    for (const gun of (Array.isArray(charger.guns) ? charger.guns : []).slice(0, 10)) {
      if (!gun || !Object.hasOwn(LABELS, gun.standard)) continue;
      const spec = LABELS[gun.standard];
      // Use a gun's power, never the summed charger/site rating (e.g. Bharat AC001 10kW).
      const powerKw = number(gun.kw),
        key = `${gun.standard}:${powerKw}`;
      const count = number(charger.count);
      const previous = connections.get(key);
      connections.set(key, {
        id: key,
        label: spec[0],
        mode: spec[1],
        powerKw,
        vehicleClasses: gun.standard.startsWith("LEV_") ? ["two_three_wheeler"] : ["CCS2", "CHADEMO"].includes(gun.standard) ? ["car"] : ["car", "two_three_wheeler"],
        count: previous && previous.count && count ? previous.count + count : count
      });
    }
  }
  return {
    id: `india-${raw.id}`,
    name: [operator || "Charging station", address.split(",").slice(0, 2).join(",").slice(0, 90) || area].filter(Boolean).join(" · ").slice(0, 180),
    lat: raw.latitude,
    lon: raw.longitude,
    address: address || `${area || "Address"} · full address needs operator confirmation`,
    addressUnclear: damaged,
    operator,
    website: null,
    phone: null,
    connections: [...connections.values()],
    points: number(raw.total_connectors),
    access: "Public directory listing; confirm site access",
    accessNotes: null,
    tariff: null,
    hours: null,
    status: "unknown",
    availability: null,
    uptimePercent: null,
    vehicleClasses: (Array.isArray(raw.vehicle_classes) ? raw.vehicle_classes : []).filter(v => ["car", "two_three_wheeler"].includes(v)),
    listedAt: SNAPSHOT,
    lastVerifiedAt: null,
    lastUpdatedAt: null,
    sourceUrl: `${BASE}/v1/stations/${encodeURIComponent(raw.id)}`,
    provider: SOURCE,
    license: "BEE public list, republished with attribution by an independent directory; no source data licence specified.",
    licenseUrl: `${BASE}/docs`
  };
}
function createChargingFinder({
  env = process.env,
  fetchImpl = (...args) => fetch(...args),
  now = () => Date.now(),
  baseService,
  cacheLimit = 120
} = {}) {
  const base = baseService || createChargingService({
    env,
    fetchImpl,
    now
  });
  const enabled = env.CHARGING_INDIA_DIRECTORY_ENABLED !== "false";
  const cache = new Map(),
    pending = new Map(),
    failed = new Map();
  let requestWindow = 0,
    requestCount = 0;
  async function page(point, pageNumber, deadline) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw Error("Directory time budget reached");
    if (now() - requestWindow >= 15 * 60000) {
      requestWindow = now();
      requestCount = 0;
    }
    // Leave room below the publisher's 100 requests/15 minutes per-client limit.
    if (requestCount >= 80) throw Error("Directory request budget reached");
    requestCount++;
    const url = new URL(`${BASE}/v1/stations/near`);
    for (const [k, v] of Object.entries({
      lat: point.lat.toFixed(3),
      lng: point.lon.toFixed(3),
      radius: Math.min(100, point.radius + 0.2),
      limit: 100,
      page: pageNumber
    })) url.searchParams.set(k, String(v));
    const r = await fetchImpl(url, {
      headers: {
        Accept: "application/json"
      },
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(7000, remaining))
    });
    if (!r.ok || Number(r.headers?.get("content-length")) > 1500000) throw Error("Directory unavailable");
    const body = await r.text();
    if (body.length > 1500000) throw Error("Directory too large");
    const d = JSON.parse(body);
    if (d.success !== true || !Array.isArray(d.data) || d.data.length > 100 || !Number.isInteger(d.meta?.total_pages) || d.meta.total_pages < 0 || !Number.isInteger(d.meta?.total_found) || d.meta.total_found < 0 || d.meta.page !== pageNumber) throw Error("Invalid directory response");
    return d;
  }
  async function directory(point) {
    const key = [point.lat.toFixed(3), point.lon.toFixed(3), point.radius].join(":");
    const saved = cache.get(key);
    const fallback = () => saved && now() - saved.at < 24 * 3600000 ? {
      ...saved,
      stale: true
    } : null;
    if (saved && now() - saved.at < 3600000) return {
      ...saved,
      stale: false
    };
    if (pending.has(key)) return pending.get(key);
    if (failed.has(key) && now() - failed.get(key) < 60000 || pending.size >= 3) return fallback();
    const task = (async () => {
      try {
        const deadline = Date.now() + 9000;
        const first = await page(point, 1, deadline),
          pages = [first];
        // A bounded five-page search; incomplete results are explicitly marked.
        for (let p = 2; p <= Math.min(5, first.meta.total_pages); p++) pages.push(await page(point, p, deadline));
        const unique = new Map();
        for (const d of pages) for (const raw of d.data) {
          const s = normaliseIndiaStation(raw);
          if (s) unique.set(s.id, s);
        }
        const entry = {
          at: now(),
          stations: [...unique.values()],
          truncated: first.meta.total_pages > 5,
          totalFound: first.meta.total_found,
          attribution: clean(first.meta.attribution, 800),
          sourceUrl: externalUrl(first.meta.source?.url) || `${BASE}/docs`
        };
        if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
        cache.set(key, entry);
        failed.delete(key);
        return {
          ...entry,
          stale: false
        };
      } catch {
        if (failed.size >= cacheLimit) failed.delete(failed.keys().next().value);
        failed.set(key, now());
        return fallback();
      } finally {
        pending.delete(key);
      }
    })();
    pending.set(key, task);
    return task;
  }
  async function stations(point) {
    if (!enabled) return base.stations(point);
    const [original, extra] = await Promise.all([base.stations(point), directory(point)]);
    if (!extra) return {
      ...original,
      coverageNotice: "Broader India directory could not refresh. Showing available Open Charge Map records; results may be incomplete.",
      coverage: []
    };
    const all = new Map();
    for (const s of [...original.stations, ...extra.stations]) {
      const distance = distanceKm(point, s);
      if (distance <= point.radius) all.set(s.id, {
        ...s,
        distanceKm: Math.round(distance * 10) / 10
      });
    }
    const records = [...all.values()].sort((a, b) => a.distanceKm - b.distanceKm);
    return {
      ...original,
      stations: records.slice(0, 600),
      dataMode: "combined",
      liveAvailability: false,
      truncated: original.truncated || extra.truncated || records.length > 600,
      coverageNotice: "Locations from available directories; coverage is incomplete. BEE listings are dated 26 Oct 2025. Working condition and free/busy status need operator confirmation." + (extra.truncated || original.truncated ? " A source result limit was reached; use a smaller radius for more local results." : ""),
      coverage: [{
        name: SOURCE,
        listedAt: SNAPSHOT,
        fetchedAt: new Date(extra.at).toISOString(),
        stale: extra.stale,
        records: extra.stations.filter(s => distanceKm(point, s) <= point.radius).length,
        sourceUrl: extra.sourceUrl,
        attribution: extra.attribution
      }],
      stale: original.stale || extra.stale,
      notice: extra.stale ? "Broader directory refresh unavailable; cached records shown." : original.stale ? "Open Charge Map refresh unavailable; its saved records are also included." : null
    };
  }
  return {
    stations,
    geocode: base.geocode,
    config: () => ({
      ...base.config(),
      broaderDirectory: enabled,
      liveAvailability: false
    })
  };
}
module.exports = {
  createChargingFinder,
  normaliseIndiaStation
};
