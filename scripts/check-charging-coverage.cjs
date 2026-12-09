"use strict";

// Explicit network smoke test. No keys, customer writes or invented stations.
const {
  createChargingFinder
} = require("../backend/services/chargingCoverage");
(async () => {
  const finder = createChargingFinder({
    env: {}
  });
  const result = await finder.stations({
    lat: 22.7196,
    lon: 75.8577,
    radius: 20
  });
  const source = result.coverage?.[0];
  const report = {
    checkedAt: new Date().toISOString(),
    area: "Indore / 20 km",
    mode: result.dataMode,
    directoryRecords: source?.records || 0,
    carRecords: result.stations.filter(s => s.vehicleClasses?.includes("car")).length,
    listedAt: source?.listedAt || null,
    fetchedAt: source?.fetchedAt || null,
    liveAvailability: result.liveAvailability,
    stale: result.stale
  };
  console.log(JSON.stringify(report, null, 2));
  if (!source || source.stale || source.records <= 2) {
    console.error("Broader directory coverage could not be confirmed. Check outbound access to the India directory; the app retains its labelled fallback.");
    process.exitCode = 1;
  }
})().catch(() => {
  console.error("Charging coverage check unavailable.");
  process.exitCode = 1;
});
