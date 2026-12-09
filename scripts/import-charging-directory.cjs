#!/usr/bin/env node
"use strict";
// Rebuild the fallback from the official OCM export. No credentials or network calls.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { normaliseStation } = require("../backend/services/chargingStations");
function importDirectory(root) {
  const git = (...args) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  const origin = git("remote", "get-url", "origin");
  if (
    !/^https:\/\/github\.com\/openchargemap\/ocm-export(?:\.git)?$/.test(origin)
  )
    throw Error(
      "Use the official https://github.com/openchargemap/ocm-export.git export.",
    );
  if (git("status", "--porcelain", "--", "data/IN", "data/referencedata.json"))
    throw Error(
      "Export source has local edits; use an unchanged official checkout.",
    );
  const refs = JSON.parse(
    fs.readFileSync(path.join(root, "data/referencedata.json"), "utf8"),
  );
  const lookup = (name, id) => refs[name].find((row) => row.ID === id);
  const provider = lookup("DataProviders", 1);
  if (!provider.IsOpenDataLicensed || !provider.License.includes("CC BY 4.0"))
    throw Error("Unexpected source license. Review before importing.");
  const stations = [];
  for (const file of fs
    .readdirSync(path.join(root, "data/IN"))
    .filter((p) => /^OCM-\d+\.json$/.test(p))
    .sort()) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(root, "data/IN", file), "utf8"),
    );
    // Only contributor records covered by the reviewed CC BY 4.0 license.
    if (raw.DataProviderID !== 1 || raw.AddressInfo?.CountryID !== 106)
      continue;
    const expanded = {
      ...raw,
      DataProvider: provider,
      OperatorInfo: lookup("Operators", raw.OperatorID),
      StatusType: lookup("StatusTypes", raw.StatusTypeID),
      UsageType: lookup("UsageTypes", raw.UsageTypeID),
      AddressInfo: { ...raw.AddressInfo, Country: { ISOCode: "IN" } },
      Connections: (raw.Connections || []).map((c) => ({
        ...c,
        ConnectionType: lookup("ConnectionTypes", c.ConnectionTypeID),
        CurrentType: lookup("CurrentTypes", c.CurrentTypeID),
      })),
    };
    const station = normaliseStation(expanded);
    if (!station) continue;
    // Provider attribution is shared in the manifest and restored at the API boundary.
    delete station.provider;
    delete station.license;
    delete station.licenseUrl;
    stations.push(station);
  }
  const data = {
    source: "Open Charge Map contributors",
    sourceUrl: "https://github.com/openchargemap/ocm-export",
    sourceCommit: git("rev-parse", "HEAD"),
    exportedAt: git("show", "-s", "--format=%cI", "HEAD"),
    license: provider.License,
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution:
      "© Open Charge Map contributors. Adapted: India-only selection, reference-data expansion and normalized fields. No live occupancy.",
    stations,
  };
  const output = path.join(
    __dirname,
    "../backend/data/charging-directory.json",
  );
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(data) + "\n");
  console.log(
    `Imported ${stations.length} attributed India records; source export ${data.exportedAt}.`,
  );
}
if (require.main === module) {
  try {
    if (!process.argv[2])
      throw Error(
        "Usage: node scripts/import-charging-directory.cjs /path/to/official/ocm-export",
      );
    importDirectory(path.resolve(process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { importDirectory };
