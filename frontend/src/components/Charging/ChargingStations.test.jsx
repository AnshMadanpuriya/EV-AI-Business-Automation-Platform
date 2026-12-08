import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import ChargingStations from "./ChargingStations";
import API from "../../utils/api";
vi.mock("../../utils/api", () => ({ default: { get: vi.fn() } }));
vi.mock("./ChargingMap", () => ({
  default: ({ stations }) => (
    <div aria-label="Charging station map">
      {stations.length} mapped stations
    </div>
  ),
}));
const station = {
  id: "ocm-101",
  name: "Fixture charging station",
  lat: 22.72,
  lon: 75.86,
  address: "Fixture Road",
  operator: "Fixture Network",
  connections: [
    { id: "1", label: "CCS (Type 2)", powerKw: 50, mode: "DC" },
    { id: "2", label: "Type 2 (Socket Only)", powerKw: 7.2, mode: "AC" },
  ],
  points: 2,
  status: "unknown",
  distanceKm: 1,
  sourceUrl: "https://openchargemap.org/site/poi/details/101",
  provider: "Fixture source",
  license: "Fixture data",
};
let root, container;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({});
  vi.stubGlobal("IntersectionObserver", undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  API.get.mockImplementation(async (path) => ({
    data:
      path === "/charging/config"
        ? {
            mode: "native",
            cities: [{ name: "Indore", lat: 22.7196, lon: 75.8577 }],
          }
        : path === "/charging/stations"
          ? {
              stations: [station],
              mode: "native",
              fetchedAt: "2026-01-01T00:00:00Z",
            }
          : { locations: [] },
  }));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const render = async () => {
  await act(async () => root.render(<ChargingStations />));
  await act(async () => vi.dynamicImportSettled?.());
};
async function change(selector, value) {
  await act(async () =>
    Simulate.change(container.querySelector(selector), { target: { value } }),
  );
}
test("station source, unknown hours and actual reported power render without a fake availability score", async () => {
  await render();
  expect(container.textContent).toContain("Fixture charging station");
  expect(container.textContent).toContain("Up to 50 kW");
  expect(container.textContent).toContain("Confirm with operator");
  expect(container.textContent).toContain(
    "Live free/busy slots and measured uptime are not supplied",
  );
  expect(container.querySelector('a[href*="maps/dir/"]').href).toContain(
    "22.72%2C75.86",
  );
});
test("power and connector filters share a connection and empty results stay honest", async () => {
  await render();
  await change('select[aria-label="Connector"]', "Type 2");
  await change('select[aria-label="Power"]', "50");
  expect(container.textContent).toContain("No matching stations reported");
  expect(container.querySelector(".charging-station-card")).toBeNull();
});
test("saved directory uses the native map and clearly dates its information", async () => {
  API.get.mockImplementation(async (path) => ({
    data:
      path === "/charging/config"
        ? { mode: "native", cities: [] }
        : {
            mode: "native",
            dataMode: "snapshot",
            snapshotAt: "2026-04-22T10:59:34Z",
            stations: [station],
          },
  }));
  await render();
  expect(container.querySelector("iframe")).toBeNull();
  expect(
    container.querySelector('[aria-label="Charging station map"]'),
  ).not.toBeNull();
  expect(container.textContent).toContain("Saved directory · 22 Apr 2026");
  expect(container.querySelector(".charging-estimator").open).toBe(false);
});
test("provider failure offers retry without loading a vendor app", async () => {
  API.get.mockImplementation(async (path) => {
    if (path === "/charging/stations")
      throw { response: { data: { message: "Station provider unavailable" } } };
    return { data: { mode: "native", cities: [] } };
  });
  await render();
  expect(container.textContent).toContain("Station provider unavailable");
  expect(container.querySelector(".charging-station-card")).toBeNull();
  API.get.mockResolvedValue({ data: { mode: "native", stations: [station] } });
  await act(async () =>
    [...container.querySelectorAll("button")]
      .find((b) => b.textContent === "Retry station list")
      .click(),
  );
  expect(container.querySelector(".charging-station-card")).not.toBeNull();
  expect(container.querySelector("iframe")).toBeNull();
});
test("LAN HTTP geolocation failure leaves city search and the map usable", async () => {
  vi.stubGlobal("isSecureContext", false);
  await render();
  await act(async () =>
    [...container.querySelectorAll("button")]
      .find((b) => b.textContent === "Near me")
      .click(),
  );
  expect(container.textContent).toContain(
    "City and PIN search still work here",
  );
  expect(
    container.querySelector('[aria-label="City or PIN code"]'),
  ).not.toBeNull();
});
test("an aborted old location search cannot replace a later selection", async () => {
  let release;
  API.get.mockImplementation(async (path) => {
    if (path === "/charging/locations")
      return new Promise((r) => {
        release = r;
      });
    return {
      data:
        path === "/charging/config"
          ? {
              mode: "native",
              cities: [{ name: "Delhi", lat: 28.6139, lon: 77.209 }],
            }
          : { stations: [] },
    };
  });
  await render();
  await change('[aria-label="City or PIN code"]', "old search");
  await act(async () => Simulate.submit(container.querySelector("form")));
  await act(async () =>
    [...container.querySelectorAll(".charging-city-row button")][0].click(),
  );
  await act(async () =>
    release({
      data: { locations: [{ name: "Old result", lat: 22, lon: 75 }] },
    }),
  );
  expect(
    container.querySelector(".charging-workspace-heading").textContent,
  ).toContain("Delhi");
  expect(container.textContent).not.toContain("Old result");
});

test("browsers without WebGL still get the same native map and station details", async () => {
  HTMLCanvasElement.prototype.getContext.mockReturnValue(null);
  await render();
  expect(container.querySelector("iframe")).toBeNull();
  expect(
    container.querySelector('[aria-label="Charging station map"]'),
  ).not.toBeNull();
  expect(container.textContent).toContain("Fixture charging station");
});

test("combined coverage dates historical listings and vehicle filters keep scooters separate", async () => {
  API.get.mockImplementation(async (path) => ({data:path === "/charging/config" ? {mode:"native",cities:[]} : {
    mode:"native", dataMode:"combined", coverageNotice:"BEE listings are dated 26 Oct 2025. Coverage is incomplete.",
    coverage:[{name:"BEE test directory",listedAt:"2025-10-26",fetchedAt:"2026-12-08",sourceUrl:"https://example.com/source",attribution:"BEE source attribution"}],
    stations:[{...station,id:"car",vehicleClasses:["car"],listedAt:"2025-10-26"},{...station,id:"scooter",name:"Fixture scooter-only",vehicleClasses:["two_three_wheeler"]}],
  }}));
  await render();
  expect(container.querySelectorAll(".charging-station-card")).toHaveLength(2);
  expect(container.querySelector(".charging-coverage-note").textContent).toContain("2025");
  expect(container.querySelector(".charging-directory-status").textContent).toContain("not live");
  expect(container.querySelector(".charging-detail-meta").textContent).toContain("26 Oct 2025");
  await change('select[aria-label="Vehicle category"]',"car");
  expect(container.querySelectorAll(".charging-station-card")).toHaveLength(1);
  expect(container.querySelector(".charging-list").textContent).not.toContain("scooter-only");
});
