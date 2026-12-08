import React, {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  MapPin,
  Navigation,
  Search,
  Zap,
  RefreshCw,
  Plug,
  SlidersHorizontal,
  Info,
  ExternalLink,
} from "lucide-react";
import API from "../../utils/api";
import ChargingEstimator from "./ChargingEstimator";
import {
  displayDate,
  directionsUrl,
  filterStations,
  matchingConnections,
} from "./chargingMath";
import "./ChargingStations.css";
const ChargingMap = lazy(() => import("./ChargingMap"));
const INITIAL = { name: "Indore", lat: 22.7196, lon: 75.8577 };
const EMPTY_FILTERS = {
  vehicle: "",
  connector: "",
  mode: "",
  minKw: "",
  operator: "",
  hideUnavailable: false,
};
const STATUS = {
  "reported-operational": "Reported operational",
  "reported-unavailable": "Reported unavailable",
  unknown: "Status not reported",
};
function StationDetails({ station, connection, onConnectionChange }) {
  return (
    <article className="charging-detail" aria-label="Selected station details">
      <div className="charging-detail-main">
        <span className="charging-small-label">SELECTED STATION</span>
        <h3>{station.name}</h3>
        <p className="charging-address">
          <MapPin size={15} />
          {station.address || "Address not reported"}
        </p>
        <div className="charging-card-tags">
          <span>
            <Plug size={14} />
            {station.operator || "Network not reported"}
          </span>
          <span>
            {station.points
              ? `${station.points} charge point${station.points === 1 ? "" : "s"}`
              : "Point count not reported"}
          </span>
        </div>
        {station.connections.length ? (
          <label className="charging-connection-select">
            Connector for time estimate
            <select
              aria-label="Connector for time estimate"
              value={connection?.id || ""}
              onChange={(e) => onConnectionChange(e.target.value)}
            >
              {station.connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ·{" "}
                  {c.powerKw ? `${c.powerKw} kW` : "Power not reported"}
                  {c.mode ? ` · ${c.mode}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="charging-muted">
            No connector specifications reported. Confirm compatibility before
            travelling.
          </p>
        )}
      </div>
      <div className="charging-detail-meta">
        <span className={`charging-status ${station.status}`}>
          {STATUS[station.status] || STATUS.unknown}
        </span>
        <dl className="charging-facts">
          <div>
            <dt>Opening hours</dt>
            <dd>{station.hours || "Confirm with operator"}</dd>
          </div>
          <div>
            <dt>Tariff</dt>
            <dd>{station.tariff || "Not reported"}</dd>
          </div>
          <div>
            <dt>Access</dt>
            <dd>{station.access || "Confirm with operator"}</dd>
          </div>
          <div>
            <dt>{station.listedAt ? "Directory listing date" : "Source verification"}</dt>
            <dd>{displayDate(station.listedAt || station.lastVerifiedAt)}</dd>
          </div>
        </dl>
        {station.vehicleClasses?.length > 0 && (
          <p className="charging-muted">Listed for: {station.vehicleClasses.map(v => v === "car" ? "Cars" : "2/3 wheelers").join(" · ")}. Confirm the connector for your model.</p>
        )}
        {station.addressUnclear && <p className="charging-notice">The source address could not be read. Confirm this location with the operator.</p>}
        {station.accessNotes && (
          <p className="charging-muted">{station.accessNotes}</p>
        )}
        <div className="charging-detail-actions">
          <a
            className="charging-primary"
            href={directionsUrl(station)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Navigation size={16} />
            Get directions
          </a>
          {station.website && (
            <a
              className="charging-secondary"
              href={station.website}
              target="_blank"
              rel="noopener noreferrer"
            >
              Operator website <ExternalLink size={14} />
            </a>
          )}
          <a
            className="charging-source-link"
            href={station.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Source record <ExternalLink size={13} />
          </a>
        </div>
      </div>
    </article>
  );
}
export default function ChargingStations() {
  const section = useRef(null),
    searchController = useRef(null),
    searchRevision = useRef(0);
  const [ready, setReady] = useState(false),
    [config, setConfig] = useState(null);
  const [point, setPoint] = useState(INITIAL),
    [query, setQuery] = useState("Indore"),
    [radius, setRadius] = useState("20");
  const [locations, setLocations] = useState([]),
    [searching, setSearching] = useState(false),
    [locating, setLocating] = useState(false),
    [searchError, setSearchError] = useState("");
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState(EMPTY_FILTERS),
    [selectedId, setSelectedId] = useState(null),
    [connectionId, setConnectionId] = useState(null),
    [mobileView, setMobileView] = useState("map");
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") {
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: "250px" },
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    API.get("/charging/config", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setConfig(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfig({ cities: [] });
      });
    return () => controller.abort();
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    setSelectedId(null);
    setConnectionId(null);
    API.get("/charging/stations", {
      params: { lat: point.lat, lon: point.lon, radius },
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.stations) || data.mode !== "native")
          throw Error("Please update the server and restart the project.");
        setData(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err.response?.data?.message ||
              err.message ||
              "Station details could not load. Please retry.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, point.lat, point.lon, radius, retry]);
  useEffect(
    () => () => {
      searchRevision.current++;
      searchController.current?.abort();
    },
    [],
  );
  const stations = useMemo(
    () => filterStations(data?.stations || [], filters),
    [data, filters],
  );
  const selected =
    stations.find((s) => s.id === selectedId) || stations[0] || null;
  const connection =
    selected?.connections.find((c) => c.id === connectionId) ||
    (selected && matchingConnections(selected, filters)[0]) ||
    selected?.connections[0] ||
    null;
  const operators = useMemo(
    () =>
      [
        ...new Set(
          (data?.stations || []).map((s) => s.operator).filter(Boolean),
        ),
      ].sort(),
    [data],
  );
  const activeFilters = Object.values(filters).filter(Boolean).length;
  function chooseLocation(location) {
    searchRevision.current++;
    searchController.current?.abort();
    setSearching(false);
    setLocating(false);
    setPoint(location);
    setQuery(location.name);
    setLocations([]);
    setSearchError("");
    setFilters(EMPTY_FILTERS);
    setMobileView("map");
  }
  async function search(event) {
    event.preventDefault();
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    const revision = ++searchRevision.current;
    setSearching(true);
    setSearchError("");
    setLocations([]);
    try {
      const { data } = await API.get("/charging/locations", {
        params: { q: query },
        signal: controller.signal,
      });
      if (controller.signal.aborted || revision !== searchRevision.current)
        return;
      const rows = data.locations || [];
      if (rows.length === 1) chooseLocation(rows[0]);
      else if (rows.length) setLocations(rows);
      else
        setSearchError(
          "No matching location in India. Try a nearby city or another PIN code.",
        );
    } catch (err) {
      if (!controller.signal.aborted && revision === searchRevision.current)
        setSearchError(
          err.response?.data?.message ||
            "Location search could not load. Select a city below or retry.",
        );
    } finally {
      if (!controller.signal.aborted && revision === searchRevision.current)
        setSearching(false);
    }
  }
  function editQuery(event) {
    searchRevision.current++;
    searchController.current?.abort();
    setSearching(false);
    setLocating(false);
    setLocations([]);
    setQuery(event.target.value);
  }
  function locate() {
    const revision = ++searchRevision.current;
    searchController.current?.abort();
    setSearching(false);
    setSearchError("");
    if (!window.isSecureContext || !navigator.geolocation) {
      setSearchError(
        "Location access needs HTTPS or localhost. City and PIN search still work here.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (revision !== searchRevision.current) return;
        if (
          coords.latitude < 6 ||
          coords.latitude > 38 ||
          coords.longitude < 68 ||
          coords.longitude > 98
        ) {
          setLocating(false);
          setSearchError("This finder covers India. Search an Indian city.");
          return;
        }
        chooseLocation({
          name: "Your location",
          lat: coords.latitude,
          lon: coords.longitude,
        });
      },
      () => {
        if (revision === searchRevision.current) {
          setLocating(false);
          setSearchError(
            "Location permission is unavailable. Search a city or PIN code instead.",
          );
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }
  const changeFilter = (key) => (e) => {
    setFilters((f) => ({
      ...f,
      [key]: key === "hideUnavailable" ? e.target.checked : e.target.value,
    }));
    setSelectedId(null);
    setConnectionId(null);
  };
  const pick = (id) => {
    setSelectedId(id);
    setConnectionId(null);
  };
  const nearbyUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`EV charging stations near ${point.lat},${point.lon}`)}`;
  return (
    <section
      id="charging-stations"
      ref={section}
      className="charging-section"
      aria-labelledby="charging-title"
    >
      <div className="charging-inner">
        <header className="charging-section-heading">
          <div>
            <span className="charging-eyebrow">
              <Zap size={15} /> INDIA CHARGING GUIDE
            </span>
            <h2 id="charging-title">Find your next charge.</h2>
            <p>
              A clear view of nearby stations, connectors and charging power.
            </p>
          </div>
          <span className="charging-source-badge">
            <MapPin size={15} /> India station directory
          </span>
        </header>
        <div className="charging-shell">
          <form className="charging-search" onSubmit={search}>
            <label className="charging-search-input">
              <Search size={18} />
              <span className="charging-sr-only">City or PIN code</span>
              <input
                aria-label="City or PIN code"
                list="charging-cities"
                maxLength={100}
                value={query}
                onChange={editQuery}
                placeholder="City or six-digit PIN code"
                required
              />
              <datalist id="charging-cities">
                {(config?.cities || []).map((c) => (
                  <option key={c.name} value={c.name} />
                ))}
              </datalist>
            </label>
            <button
              className="charging-primary"
              type="submit"
              disabled={searching}
            >
              {searching ? "Searching…" : "Find chargers"}
            </button>
            <button
              className="charging-secondary"
              type="button"
              disabled={locating}
              onClick={locate}
            >
              <Navigation size={16} />
              {locating ? "Locating…" : "Near me"}
            </button>
            <label className="charging-radius">
              <span className="charging-sr-only">Search radius</span>
              <select
                aria-label="Search radius"
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
              >
                {[5, 10, 20, 50].map((k) => (
                  <option key={k} value={k}>
                    {k} km radius
                  </option>
                ))}
              </select>
            </label>
          </form>
          <div className="charging-city-row">
            <span>Explore</span>
            {(config?.cities?.slice(0, 6) || []).map((city) => (
              <button
                key={city.name}
                type="button"
                className={point.name === city.name ? "is-active" : ""}
                onClick={() => chooseLocation(city)}
              >
                {city.name}
              </button>
            ))}
          </div>
          {searchError && (
            <p className="charging-error" role="alert">
              {searchError}
            </p>
          )}
          {locations.length > 0 && (
            <div
              className="charging-location-results"
              aria-label="Choose a location"
            >
              {locations.map((loc, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => chooseLocation(loc)}
                >
                  <MapPin size={15} />
                  {loc.name}
                </button>
              ))}
            </div>
          )}
          <details className="charging-filter-drawer">
            <summary>
              <SlidersHorizontal size={15} />
              Connector &amp; power filters
              {activeFilters > 0 && <span>{activeFilters} active</span>}
            </summary>
            <div
              className="charging-filters"
              aria-label="Charging station filters"
            >
              <label>
                Vehicle
                <select aria-label="Vehicle category" value={filters.vehicle} onChange={changeFilter("vehicle")}>
                  <option value="">All vehicles</option>
                  <option value="car">Cars</option>
                  <option value="two_three_wheeler">2/3 wheelers</option>
                </select>
              </label>
              <label>
                Connector
                <select
                  aria-label="Connector"
                  value={filters.connector}
                  onChange={changeFilter("connector")}
                >
                  <option value="">Any connector</option>
                  {["CCS2", "Type 2", "CHAdeMO", "Other"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Charging type
                <select
                  aria-label="Charging type"
                  value={filters.mode}
                  onChange={changeFilter("mode")}
                >
                  <option value="">AC + DC</option>
                  <option>AC</option>
                  <option>DC</option>
                </select>
              </label>
              <label>
                Power
                <select
                  aria-label="Power"
                  value={filters.minKw}
                  onChange={changeFilter("minKw")}
                >
                  <option value="">Any power</option>
                  <option value="22">22 kW+</option>
                  <option value="50">50 kW+</option>
                  <option value="100">100 kW+</option>
                </select>
              </label>
              <label>
                Network
                <select
                  aria-label="Network"
                  value={filters.operator}
                  onChange={changeFilter("operator")}
                >
                  <option value="">Any network</option>
                  {operators.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <label className="charging-checkbox">
                <input
                  type="checkbox"
                  checked={filters.hideUnavailable}
                  onChange={changeFilter("hideUnavailable")}
                />
                Hide reported unavailable
              </label>
              <button
                type="button"
                className="charging-text-button"
                onClick={() => setFilters(EMPTY_FILTERS)}
              >
                Reset filters
              </button>
            </div>
          </details>
          {data?.coverageNotice && <p className="charging-coverage-note" role="status"><Info size={16} />{data.coverageNotice}</p>}
          <div className="charging-workspace-heading">
            <div>
              <h3>
                <MapPin size={16} />
                {point.name}
              </h3>
              <p role="status">
                {loading
                  ? "Loading station directory…"
                  : `${stations.length} station record${stations.length === 1 ? "" : "s"} within ${radius} km`}
              </p>
            </div>
            <div
              className="charging-view-toggle"
              role="group"
              aria-label="Charging view"
            >
              {["map", "list"].map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={mobileView === view}
                  onClick={() => setMobileView(view)}
                >
                  {view === "map" ? "Map" : "List"}
                </button>
              ))}
            </div>
          </div>
          <div
            className={`charging-workspace is-${mobileView}`}
            aria-busy={loading}
          >
            <div
              className="charging-list"
              aria-label="Nearby charging stations"
            >
              {loading || !ready ? (
                <div className="charging-empty" role="status">
                  <RefreshCw size={22} />
                  <strong>Finding nearby stations…</strong>
                </div>
              ) : error ? (
                <div className="charging-empty">
                  <Info size={22} />
                  <p className="charging-error" role="alert">
                    {error}
                  </p>
                  <button
                    type="button"
                    className="charging-primary"
                    onClick={() => setRetry((r) => r + 1)}
                  >
                    Retry station list
                  </button>
                  <a href={nearbyUrl} target="_blank" rel="noopener noreferrer">
                    Search stations in Maps
                  </a>
                </div>
              ) : !stations.length ? (
                <div className="charging-empty">
                  <MapPin size={24} />
                  <strong>No matching stations reported</strong>
                  <p>
                    Coverage is incomplete. Try a wider radius or reset your
                    filters.
                  </p>
                  <button
                    type="button"
                    className="charging-secondary"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                  >
                    Reset filters
                  </button>
                  <a href={nearbyUrl} target="_blank" rel="noopener noreferrer">
                    Search stations in Maps
                  </a>
                </div>
              ) : (
                stations.map((station, index) => {
                  const powers = station.connections.map((c) => c.powerKw || 0),
                    maxPower = Math.max(0, ...powers);
                  return (
                    <button
                      key={station.id}
                      type="button"
                      className={`charging-station-card ${selected?.id === station.id ? "is-selected" : ""}`}
                      aria-pressed={selected?.id === station.id}
                      onClick={() => pick(station.id)}
                    >
                      <span className="charging-card-top">
                        <span className="charging-card-number">
                          {index + 1}
                        </span>
                        <strong>{station.name}</strong>
                        <small>{station.distanceKm} km</small>
                      </span>
                      <span className="charging-card-address">
                        {station.address || "Address not reported"}
                      </span>
                      <span className="charging-card-tags">
                        <span>
                          <Zap size={13} />
                          {maxPower
                            ? `Up to ${maxPower} kW`
                            : "Power not reported"}
                        </span>
                        <span>
                          {station.connections[0]?.label ||
                            "Connector not reported"}
                        </span>
                      </span>
                      {station.vehicleClasses?.length > 0 && <span className="charging-vehicle-label">{station.vehicleClasses.map(v => v === "car" ? "Cars" : "2/3 wheelers").join(" · ")}</span>}
                      <span className={`charging-status ${station.status}`}>
                        {STATUS[station.status] || STATUS.unknown}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="charging-map-panel">
              <Suspense
                fallback={
                  <div className="charging-map-placeholder" role="status">
                    Loading map…
                  </div>
                }
              >
                {ready ? (
                  <ChargingMap
                    point={point}
                    stations={stations}
                    selectedId={selected?.id}
                    onSelect={pick}
                  />
                ) : (
                  <div className="charging-map-placeholder">
                    Map loads when this section is in view.
                  </div>
                )}
              </Suspense>
            </div>
          </div>
          <div className="charging-map-caption">
            <span>Tap a pin or station · distances are straight-line</span>
            <a href={nearbyUrl} target="_blank" rel="noopener noreferrer">
              Open in Maps <ExternalLink size={12} />
            </a>
          </div>
          <div className="charging-directory-status">
            <Info size={15} />
            <span>
              {data?.dataMode === "combined"
                ? "Combined station directories"
                : data?.dataMode === "snapshot"
                ? `Saved directory · ${displayDate(data.snapshotAt)}`
                : data?.fetchedAt
                  ? `Directory fetched · ${displayDate(data.fetchedAt)}`
                  : "Station directory"}
              <span className="charging-status-separator"> · </span>Free/busy
              status is not live.
            </span>
          </div>
          {data?.coverage?.map(source => <p className="charging-source-summary" key={source.name}>
            <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">{source.name}</a> · listed {displayDate(source.listedAt)} · fetched {displayDate(source.fetchedAt)}{source.stale ? " · cached, refresh unavailable" : ""}
          </p>)}
          {data?.notice && (
            <p className="charging-notice" role="status">
              {data.notice}
            </p>
          )}
          {selected && (
            <StationDetails
              station={selected}
              connection={connection}
              onConnectionChange={setConnectionId}
            />
          )}
          <ChargingEstimator connection={connection} />
        </div>
        <details className="charging-data-note">
          <summary>About station data &amp; reliability</summary>
          <p>
            Saved directory:{" "}
            <a
              href="https://openchargemap.org"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Charge Map contributors
            </a>{" "}
            ·{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY 4.0
            </a>
            . India selection and fields adapted for this finder.{" "}
            {data?.dataMode === "snapshot"
              ? `This is a saved export from ${displayDate(data.snapshotAt)}, not a current network feed. `
              : ""}
            {data?.coverage?.map(source => <React.Fragment key={source.name}>{source.attribution} </React.Fragment>)}
            Records from different networks may share a site. Vehicle filters include only records with a reported vehicle category. Live free/busy slots and measured uptime are not supplied. Confirm
            the connector, tariff, hours and working condition with the operator
            before travelling.{" "}
            {selected?.provider &&
              `Selected record: ${selected.provider}. ${selected.license} `}
            {data?.truncated &&
              "A source result limit was reached; narrow the radius for more local records. "}
            Location search © OpenStreetMap contributors.
          </p>
        </details>
      </div>
    </section>
  );
}
