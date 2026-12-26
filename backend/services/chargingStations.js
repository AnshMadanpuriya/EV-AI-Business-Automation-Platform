"use strict";
// Provider adapter: directory status is deliberately separate from live occupancy.
// Lazy loading lets the export importer build this file on a fresh checkout.
const directory = () => require("../data/charging-directory.json");
const CITIES = [
  ["Indore", 22.7196, 75.8577],
  ["Delhi", 28.6139, 77.209],
  ["Mumbai", 19.076, 72.8777],
  ["Bengaluru", 12.9716, 77.5946],
  ["Pune", 18.5204, 73.8567],
  ["Hyderabad", 17.385, 78.4867],
  ["Chennai", 13.0827, 80.2707],
  ["Kolkata", 22.5726, 88.3639],
  ["Ahmedabad", 23.0225, 72.5714],
  ["Jaipur", 26.9124, 75.7873],
  ["Bhopal", 23.2599, 77.4126],
  ["Sagar", 23.8388, 78.7378],
  ["Lucknow", 26.8467, 80.9462],
  ["Chandigarh", 30.7333, 76.7794],
  ["Kochi", 9.9312, 76.2673],
  ["Surat", 21.1702, 72.8311],
  ["Nagpur", 21.1458, 79.0882],
  ["Nashik", 19.9975, 73.7898],
  ["Gurugram", 28.4595, 77.0266],
  ["Noida", 28.5355, 77.391],
  ["Coimbatore", 11.0168, 76.9558],
  ["Thiruvananthapuram", 8.5241, 76.9366],
  ["Bhubaneswar", 20.2961, 85.8245],
  ["Guwahati", 26.1445, 91.7362],
].map(([name, lat, lon]) => ({ name, lat, lon }));
const text = (value, max = 300) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f]/g, " ")
        .trim()
        .slice(0, max)
    : "";
const positive = (value, max = 10000) =>
  Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= max
    ? Number(value)
    : null;
function externalUrl(value) {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
function validPoint(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 6 &&
    lat <= 38 &&
    lon >= 68 &&
    lon <= 98
  );
}
function isoDate(value) {
  const date = Date.parse(value);
  return Number.isFinite(date) && date <= Date.now() + 86400000
    ? new Date(date).toISOString()
    : null;
}
function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function normaliseStation(raw) {
  const a = raw?.AddressInfo;
  if (
    !a ||
    !Number.isInteger(raw.ID) ||
    raw.ID <= 0 ||
    !validPoint(a.Latitude, a.Longitude) ||
    (a.Country?.ISOCode && a.Country.ISOCode !== "IN")
  )
    return null;
  const connections = (Array.isArray(raw.Connections) ? raw.Connections : [])
    .slice(0, 30)
    .map((c, index) => {
      const connectorTitle = text(c.ConnectionType?.Title, 100);
      const label =
        !connectorTitle || /^(unknown|not set)$/i.test(connectorTitle)
          ? "Connector not reported"
          : connectorTitle;
      const mode =
        c.CurrentTypeID === 30 ||
        /\bDC\b|direct/i.test(c.CurrentType?.Title || "")
          ? "DC"
          : /alternating|\bAC\b/i.test(c.CurrentType?.Title || "") ||
              [10, 20].includes(c.CurrentTypeID)
            ? "AC"
            : null;
      return {
        id: String(c.ID || index),
        label,
        powerKw:
          positive(c.PowerKW, 1000) === null
            ? null
            : Math.round(Number(c.PowerKW) * 100) / 100,
        mode,
        count: positive(c.Quantity, 1000),
      };
    });
  const status =
    typeof raw.StatusType?.IsOperational === "boolean"
      ? raw.StatusType.IsOperational
        ? "reported-operational"
        : "reported-unavailable"
      : "unknown";
  return {
    id: `ocm-${raw.ID}`,
    name: text(a.Title, 160) || "Charging station",
    lat: a.Latitude,
    lon: a.Longitude,
    address: [
      a.AddressLine1,
      a.AddressLine2,
      a.Town,
      a.StateOrProvince,
      a.Postcode,
    ]
      .map((v) => text(v, 120))
      .filter(Boolean)
      .join(", "),
    operator: /^\(?(unknown|unknown operator)\)?$/i.test(
      text(raw.OperatorInfo?.Title, 120),
    )
      ? null
      : text(raw.OperatorInfo?.Title, 120) || null,
    website:
      externalUrl(raw.OperatorInfo?.WebsiteURL) || externalUrl(a.RelatedURL),
    phone: text(a.ContactTelephone1, 60) || null,
    connections,
    points: positive(raw.NumberOfPoints, 1000),
    access: text(raw.UsageType?.Title, 150) || null,
    accessNotes: text(a.AccessComments, 500) || null,
    tariff: text(raw.UsageCost, 500) || null,
    hours: null,
    status,
    // No inference from operational=true to free slots, 24/7, uptime or a review rating.
    availability: null,
    uptimePercent: null,
    lastVerifiedAt: isoDate(raw.DateLastVerified),
    lastUpdatedAt: isoDate(raw.DateLastStatusUpdate),
    sourceUrl: `https://openchargemap.org/site/poi/details/${raw.ID}`,
    provider:
      text(raw.DataProvider?.Title, 150) || "Open Charge Map contributors",
    license:
      text(raw.DataProvider?.License, 500) || "See source record for licensing",
    licenseUrl: externalUrl(raw.DataProvider?.WebsiteURL),
  };
}
function parseSearch(query) {
  for (const field of ["lat", "lon", "radius"])
    if (
      typeof query[field] !== "string" ||
      !query[field].trim() ||
      !/^[-+]?\d+(?:\.\d+)?$/.test(query[field])
    )
      throw Object.assign(
        new Error("Enter valid coordinates and a search radius."),
        { status: 400 },
      );
  const lat = Number(query.lat),
    lon = Number(query.lon),
    radius = Number(query.radius);
  if (!validPoint(lat, lon) || radius < 1 || radius > 50)
    throw Object.assign(
      new Error("Search within India using a radius from 1 to 50 km."),
      { status: 400 },
    );
  return { lat, lon, radius };
}
function createChargingService({
  env = process.env,
  fetchImpl = (...args) => fetch(...args),
  now = () => Date.now(),
  cacheLimit = 120,
} = {}) {
  const cache = new Map(),
    pending = new Map(),
    places = new Map();
  let lastGeoStart = 0,
    geoQueue = Promise.resolve(),
    geoQueued = 0;
  const apiKey = () => text(env.OPENCHARGEMAP_API_KEY, 200);
  const agent =
    "EVShowroomChargingFinder/1.0 (+https://github.com/AnshMadanpuriya/EV-AI-Business-Automation-Platform)";
  const error = (message, status = 503) =>
    Object.assign(new Error(message), { status });
  function config() {
    return {
      mode: "native",
      dataMode: apiKey() ? "provider" : "snapshot",
      snapshotAt: directory().exportedAt,
      cities: CITIES,
      defaultLocation: CITIES[0],
      source: "Open Charge Map",
      sourceUrl: "https://openchargemap.org",
      liveAvailability: false,
    };
  }
  async function readJson(url, headers = {}) {
    const response = await fetchImpl(url, {
      headers: { "User-Agent": agent, Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (!response.ok)
      throw error(
        "Charging data could not be refreshed. Please retry shortly.",
      );
    const contentLength = Number(response.headers?.get("content-length") || 0);
    if (contentLength > 2500000)
      throw error("Charging response was too large.");
    const body = await response.text();
    if (body.length > 2500000) throw error("Charging response was too large.");
    try {
      return JSON.parse(body);
    } catch {
      throw error("Charging data could not be read.");
    }
  }
  async function stations(point) {
    const savedDirectory = (providerUnavailable = false) => {
      const saved = directory();
      const nearby = saved.stations
        .map((s) => ({ ...s, distanceKm: distanceKm(point, s) }))
        .filter((s) => s.distanceKm <= point.radius)
        .sort((a, b) => a.distanceKm - b.distanceKm);
      return {
        success: true,
        mode: "native",
        dataMode: "snapshot",
        source: saved.source,
        sourceUrl: saved.sourceUrl,
        sourceCommit: saved.sourceCommit,
        snapshotAt: saved.exportedAt,
        fetchedAt: null,
        stale: providerUnavailable,
        liveAvailability: false,
        truncated: nearby.length > 100,
        stations: nearby.slice(0, 100).map((s) => ({
          ...s,
          distanceKm: Math.round(s.distanceKm * 10) / 10,
          provider: saved.source,
          license: saved.license,
          licenseUrl: saved.licenseUrl,
        })),
        notice: providerUnavailable
          ? "Provider refresh unavailable. Showing the saved directory; confirm current conditions with the operator."
          : "Saved station directory. Coverage may be incomplete; confirm current conditions with the operator.",
      };
    };
    if (!apiKey()) return savedDirectory();
    const key = [point.lat.toFixed(3), point.lon.toFixed(3), point.radius].join(
      ":",
    );
    const existing = cache.get(key);
    const decorate = (entry, stale = false) => ({
      success: true,
      mode: "native",
      dataMode: "provider",
      source: "Open Charge Map",
      sourceUrl: "https://openchargemap.org",
      liveAvailability: false,
      stations: entry.stations
        .map((s) => ({
          ...s,
          distanceKm: distanceKm(point, s),
        }))
        .filter((s) => s.distanceKm <= point.radius)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .map((s) => ({ ...s, distanceKm: Math.round(s.distanceKm * 10) / 10 })),
      fetchedAt: new Date(entry.at).toISOString(),
      stale,
      truncated: entry.truncated,
      notice: stale
        ? "Showing saved station information. The provider could not be refreshed."
        : null,
    });
    if (existing && now() - existing.at < 15 * 60000) return decorate(existing);
    const task =
      pending.get(key) ||
      (async () => {
        // Query a slightly expanded area around the cache cell; distance is recalculated per caller.
        const url = new URL("https://api.openchargemap.io/v3/poi/");
        for (const [k, v] of Object.entries({
          output: "json",
          countrycode: "IN",
          latitude: point.lat.toFixed(3),
          longitude: point.lon.toFixed(3),
          distance: point.radius + 0.2,
          distanceunit: "KM",
          maxresults: 100,
          compact: false,
          verbose: true,
          opendata: true,
        }))
          url.searchParams.set(k, String(v));
        const rows = await readJson(url, { "X-API-Key": apiKey() });
        if (!Array.isArray(rows))
          throw error("Charging data could not be read.");
        const unique = new Map();
        for (const row of rows) {
          const station = normaliseStation(row);
          if (station) unique.set(station.id, station);
        }
        const entry = {
          at: now(),
          stations: [...unique.values()],
          truncated: rows.length >= 100,
        };
        if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
        cache.set(key, entry);
        return entry;
      })();
    pending.set(key, task);
    try {
      return decorate(await task);
    } catch {
      if (existing && now() - existing.at < 24 * 3600000)
        return decorate(existing, true);
      return savedDirectory(true);
    } finally {
      if (pending.get(key) === task) pending.delete(key);
    }
  }
  async function geocode(query) {
    if (
      typeof query !== "string" ||
      query.trim().length < 2 ||
      query.length > 100 ||
      /[<>\u0000-\u001f]/.test(query)
    )
      throw error("Enter an Indian city or six-digit PIN code.", 400);
    const key = query.trim().toLowerCase();
    const preset = CITIES.find(
      (c) =>
        c.name.toLowerCase() === key ||
        (key === "bangalore" && c.name === "Bengaluru"),
    );
    if (preset) return [preset];
    const saved = places.get(key);
    if (saved && now() - saved.at < 7 * 86400000) return saved.rows;
    if (geoQueued >= 4)
      throw error(
        "Location search is busy. Select a city or retry shortly.",
        429,
      );
    // Explicit submit only. One serial queue for this single-instance application; never autocomplete.
    geoQueued++;
    const task = geoQueue
      .catch(() => {})
      .then(async () => {
        const delay = Math.max(0, lastGeoStart + 1100 - Date.now());
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        lastGeoStart = Date.now();
        const base =
          env.CHARGING_GEOCODER_URL ||
          "https://nominatim.openstreetmap.org/search";
        const url = new URL(base);
        if (url.protocol !== "https:")
          throw error("Location search is not configured.");
        for (const [k, v] of Object.entries({
          q: /^\d{6}$/.test(key) ? `${key}, India` : query.trim(),
          countrycodes: "in",
          format: "jsonv2",
          addressdetails: 1,
          limit: 5,
        }))
          url.searchParams.set(k, v);
        const data = await readJson(url);
        if (!Array.isArray(data))
          throw error("Location search could not be read.");
        const rows = data
          .filter(
            (p) =>
              p.address?.country_code === "in" &&
              validPoint(Number(p.lat), Number(p.lon)),
          )
          .map((p) => ({
            name: text(p.display_name, 200),
            lat: Number(p.lat),
            lon: Number(p.lon),
          }));
        if (places.size >= 200) places.delete(places.keys().next().value);
        places.set(key, { at: now(), rows });
        return rows;
      });
    geoQueue = task;
    try {
      return await task;
    } finally {
      geoQueued--;
    }
  }
  return { config, stations, geocode };
}
module.exports = {
  createChargingService,
  normaliseStation,
  parseSearch,
  externalUrl,
  distanceKm,
};
