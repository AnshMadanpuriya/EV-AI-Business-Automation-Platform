import {
  estimateCharge,
  filterStations,
  matchingConnections,
  directionsUrl,
} from "./chargingMath";
test("time uses battery energy and the smaller of charger and vehicle power", () => {
  const r = estimateCharge({
    batteryKwh: 40,
    fromPercent: 20,
    toPercent: 80,
    chargerKw: 150,
    vehicleLimitKw: 50,
    mode: "DC",
  });
  expect(r.batteryEnergyKwh).toBe(24);
  expect(r.effectiveKw).toBe(50);
  expect(r.minMinutes).toBe(34);
  expect(r.maxMinutes).toBe(44);
});
test("AC losses and DC taper over 80 percent have explicit different planning ranges", () => {
  const input = {
    batteryKwh: 40,
    fromPercent: 20,
    toPercent: 90,
    chargerKw: 7.2,
    vehicleLimitKw: 7.2,
  };
  const dc = estimateCharge({ ...input, mode: "DC" }),
    ac = estimateCharge({ ...input, mode: "AC" });
  expect(dc.maxMinutes).toBeGreaterThan(ac.maxMinutes);
});
test("invalid and reversed charge inputs do not produce a time", () => {
  const input = {
    batteryKwh: 40,
    fromPercent: 20,
    toPercent: 80,
    chargerKw: 50,
    vehicleLimitKw: 50,
    mode: "DC",
  };
  for (const patch of [
    { batteryKwh: 0 },
    { batteryKwh: Infinity },
    { fromPercent: -1 },
    { toPercent: 101 },
    { fromPercent: 80, toPercent: 20 },
    { chargerKw: 0 },
    { vehicleLimitKw: 0 },
    { mode: "Unknown" },
  ])
    expect(estimateCharge({ ...input, ...patch })).toBeNull();
});
test("connector mode and power must match the same connection, not another connector on site", () => {
  const station = {
    id: "x",
    status: "unknown",
    connections: [
      { label: "Type 2 (Socket Only)", powerKw: 7.2, mode: "AC" },
      { label: "CCS (Type 2)", powerKw: 150, mode: "DC" },
    ],
  };
  expect(
    filterStations([station], { connector: "Type 2", minKw: "50" }),
  ).toEqual([]);
  expect(
    matchingConnections(station, {
      connector: "CCS2",
      mode: "DC",
      minKw: "50",
    })[0].powerKw,
  ).toBe(150);
  expect(filterStations([station], { hideUnavailable: true })).toHaveLength(1);
  expect(
    filterStations([{ ...station, status: "reported-unavailable" }], {
      hideUnavailable: true,
    }),
  ).toEqual([]);
});
test("map and directions use encoded numeric coordinates", () => {
  expect(directionsUrl({ lat: 22.7, lon: 75.8 })).toContain(
    "destination=22.7%2C75.8",
  );
});

test("vehicle category excludes unknown and incompatible records without guessing from network", () => {
  const rows = [
    { id:"car", vehicleClasses:["car"], connections:[] },
    { id:"scooter", vehicleClasses:["two_three_wheeler"], connections:[] },
    { id:"unknown", connections:[] },
  ];
  expect(filterStations(rows,{vehicle:"car"}).map(s=>s.id)).toEqual(["car"]);
  expect(filterStations(rows,{vehicle:"two_three_wheeler"}).map(s=>s.id)).toEqual(["scooter"]);
  expect(filterStations(rows,{})).toHaveLength(3);
});

test("car power filters cannot borrow a scooter-only gun at a mixed site", () => {
  const site={vehicleClasses:["car","two_three_wheeler"],connections:[
    {label:"CCS2",powerKw:25,mode:"DC",vehicleClasses:["car"]},
    {label:"LEV DC",powerKw:60,mode:"DC",vehicleClasses:["two_three_wheeler"]},
  ]};
  expect(filterStations([site],{vehicle:"car",minKw:"50"})).toEqual([]);
  expect(filterStations([site],{vehicle:"two_three_wheeler",minKw:"50"})).toHaveLength(1);
});
