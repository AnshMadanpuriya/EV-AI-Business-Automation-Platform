export function estimateCharge({
  batteryKwh,
  fromPercent,
  toPercent,
  chargerKw,
  vehicleLimitKw,
  mode,
}) {
  const raw = [batteryKwh, fromPercent, toPercent, chargerKw, vehicleLimitKw];
  if (
    raw.some(
      (value) =>
        value === null ||
        value === undefined ||
        (typeof value === "string" && !value.trim()),
    )
  )
    return null;
  const values = raw.map(Number);
  const [battery, from, to, power, limit] = values;
  if (
    !values.every(Number.isFinite) ||
    battery <= 0 ||
    battery > 250 ||
    from < 0 ||
    to > 100 ||
    to <= from ||
    power <= 0 ||
    power > 1000 ||
    limit <= 0 ||
    limit > 1000 ||
    !["AC", "DC"].includes(mode)
  )
    return null;
  const batteryEnergyKwh = (battery * (to - from)) / 100,
    effectiveKw = Math.min(power, limit);
  // Planning ranges, not an OEM charging curve. DC above 80% has wider taper allowance.
  const factors =
    mode === "AC" ? [1.1, 1.25] : to > 80 ? [1.35, 2] : [1.15, 1.5];
  return {
    batteryEnergyKwh,
    effectiveKw,
    minMinutes: Math.ceil((batteryEnergyKwh / effectiveKw) * 60 * factors[0]),
    maxMinutes: Math.ceil((batteryEnergyKwh / effectiveKw) * 60 * factors[1]),
  };
}
export function duration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60;
  return `${hours} hr${rest ? ` ${rest} min` : ""}`;
}
export function connectorGroup(label = "") {
  if (/CCS|combo/i.test(label)) return "CCS2";
  if (/CHAdeMO/i.test(label)) return "CHAdeMO";
  if (/Type\s*2|Mennekes/i.test(label)) return "Type 2";
  if (/Bharat|IEC 60309|BS1363|domestic|3.pin/i.test(label)) return "Other";
  return "Other";
}
export function matchingConnections(station, filters) {
  return station.connections.filter(
    (c) =>
      (!filters.connector || connectorGroup(c.label) === filters.connector) &&
      (!filters.mode || c.mode === filters.mode) &&
      (!filters.minKw || c.powerKw >= Number(filters.minKw)),
  );
}
export function filterStations(stations, filters) {
  return stations.filter(
    (s) =>
      (!filters.operator || s.operator === filters.operator) &&
      (!filters.hideUnavailable || s.status !== "reported-unavailable") &&
      ((!filters.connector && !filters.mode && !filters.minKw) ||
        matchingConnections(s, filters).length),
  );
}
export function directionsUrl(station) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${station.lat},${station.lon}`)}&travelmode=driving`;
}
export function embeddedUrl(point) {
  return `https://map.openchargemap.io/?mode=embedded&latitude=${encodeURIComponent(point.lat)}&longitude=${encodeURIComponent(point.lon)}&zoom=12`;
}
export function displayDate(value) {
  if (!value) return "Not reported";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not reported";
}
