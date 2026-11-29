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
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Plug,
  Info,
} from "lucide-react";
import API from "../../utils/api";
import ChargingEstimator from "./ChargingEstimator";
import {
  displayDate,
  directionsUrl,
  embeddedUrl,
  filterStations,
  matchingConnections,
} from "./chargingMath";
import "./ChargingStations.css";
const ChargingMap = lazy(() => import("./ChargingMap"));
const INITIAL = { name: "Indore", lat: 22.7196, lon: 75.8577 };
const STATUS = {
  "reported-operational": "Reported operational",
  "reported-unavailable": "Reported unavailable",
  unknown: "Operating status not reported",
};
const EMPTY_FILTERS = {
  connector: "",
  mode: "",
  minKw: "",
  operator: "",
  hideUnavailable: false,
};
function StationDetails({ station, connection, onConnectionChange }) {
  return (
    <article className="charging-detail" aria-label="Selected station details">
      <div className="charging-detail-heading">
        <span className="charging-small-label">STATION DETAILS</span>
        <a href={station.sourceUrl} target="_blank" rel="noopener noreferrer">
          Source record <ArrowUpRight size={14} />
        </a>
      </div>
      <h3>{station.name}</h3>
      <p>{station.address || "Address not reported"}</p>
      <div className="charging-detail-actions">
        <a
          className="charging-primary"
          href={directionsUrl(station)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation size={16} /> Get directions
        </a>
        {station.website && (
          <a
            className="charging-secondary"
            href={station.website}
            target="_blank"
            rel="noopener noreferrer"
          >
            Operator website <ArrowUpRight size={15} />
          </a>
        )}
      </div>
      <dl className="charging-facts">
        <div>
          <dt>Operator</dt>
          <dd>{station.operator || "Not reported"}</dd>
        </div>
        <div>
          <dt>Charge points</dt>
          <dd>
            {station.points ? `${station.points} reported` : "Not reported"}
          </dd>
        </div>
        <div>
          <dt>Opening hours</dt>
          <dd>{station.hours || "Confirm with operator"}</dd>
        </div>
        <div>
          <dt>Access</dt>
          <dd>{station.access || "Confirm with operator"}</dd>
        </div>
      </dl>
      {station.connections.length > 0 ? (
        <label className="charging-connection-select">
          Connector for time estimate
          <select
            aria-label="Connector for time estimate" value={connection?.id || ""}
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
        <p>
          No connector specifications reported. Confirm compatibility before
          travelling.
        </p>
      )}
      {station.tariff && (
        <p>
          <strong>Tariff reported by source:</strong> {station.tariff}
        </p>
      )}
      {station.accessNotes && <p>{station.accessNotes}</p>}
      <div className="charging-evidence">
        <ShieldCheck size={19} />
        <div>
          <strong>{STATUS[station.status] || STATUS.unknown}</strong>
          <p>
            Live free/busy slots and measured uptime are not supplied. Reported
            operation is not a guarantee of availability.
          </p>
          <small>
            Source verification: {displayDate(station.lastVerifiedAt)} · Record
            update: {displayDate(station.lastUpdatedAt)}
          </small>
        </div>
      </div>
      <p className="charging-attribution">
        Data: {station.provider}. {station.license}{" "}
        {station.licenseUrl && (
          <a
            href={station.licenseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Provider terms
          </a>
        )}
      </p>
    </article>
  );
}
export default function ChargingStations() {
  const section = useRef(null),
    searchController = useRef(null),
    searchRevision = useRef(0);
  const [ready, setReady] = useState(false),
    [config, setConfig] = useState(null),
    [point, setPoint] = useState(INITIAL),
    [query, setQuery] = useState("Indore"),
    [radius, setRadius] = useState("20");
  const [locations, setLocations] = useState([]),
    [searching, setSearching] = useState(false),
    [locating, setLocating] = useState(false),
    [searchError, setSearchError] = useState("");
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [providerMode, setProviderMode] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS),
    [selectedId, setSelectedId] = useState(null),
    [connectionId, setConnectionId] = useState(null),
    [mobileView, setMobileView] = useState("map");
  const native = config?.mode === "native" && !providerMode;
  const [canEmbed, setCanEmbed] = useState(null);
  useEffect(() => {
    if (!config || native) return;
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
      setCanEmbed(Boolean(context));
      context?.getExtension?.('WEBGL_lose_context')?.loseContext();
    } catch { setCanEmbed(false); }
  }, [config, native]);
  useEffect(() => {
    const el = section.current;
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
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    API.get("/charging/config", { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setConfig(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setConfig({ mode: "embedded", cities: [] });
      });
    return () => controller.abort();
  }, [ready]);
  useEffect(() => {
    if (!ready || !native) return;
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
        if (data.mode === "embedded") {
          setProviderMode(true);
          return;
        }
        setData(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err.response?.data?.message ||
              "Station details could not load. Retry or use the provider map.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, native, point.lat, point.lon, radius, retry]);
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
  const mapUrl = embeddedUrl(point);
  return (
    <section
      id="charging-stations"
      ref={section}
      className="charging-section"
      aria-labelledby="charging-title"
    >
      <div className="charging-inner">
        <div className="charging-section-heading">
          <div>
            <span className="charging-eyebrow">
              <Plug size={16} /> CHARGE WITH CONFIDENCE
            </span>
            <h2 id="charging-title">
              Your next charge.
              <br />
              <em>Closer than you think.</em>
            </h2>
            <p>
              Find charging locations across India, check the details and plan
              your next stop.
            </p>
          </div>
          <span className="charging-source-badge">
            <span /> Open Charge Map directory
          </span>
        </div>
        <form className="charging-search" onSubmit={search}>
          <label className="charging-search-input">
            <Search size={19} />
            <span className="charging-sr-only">City or PIN code</span>
            <input
              aria-label="City or PIN code"
              list="charging-cities"
              maxLength={100}
              value={query}
              onChange={editQuery}
              placeholder="Search an Indian city or PIN code"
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
            {searching ? "Searching…" : "Find chargers"} <Search size={16} />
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
            {locations.map((loc, index) => (
              <button
                type="button"
                key={index}
                onClick={() => chooseLocation(loc)}
              >
                <MapPin size={15} />
                {loc.name}
              </button>
            ))}
          </div>
        )}
        {native && (
          <div
            className="charging-filters"
            aria-label="Charging station filters"
          >
            <label>
              Radius
              <select
                aria-label="Search radius"
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
              >
                {[5, 10, 20, 50].map((k) => (
                  <option key={k} value={k}>
                    {k} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Connector
              <select
                aria-label="Connector" value={filters.connector}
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
              <select aria-label="Charging type" value={filters.mode} onChange={changeFilter("mode")}>
                <option value="">AC + DC</option>
                <option>AC</option>
                <option>DC</option>
              </select>
            </label>
            <label>
              Power
              <select aria-label="Power" value={filters.minKw} onChange={changeFilter("minKw")}>
                <option value="">Any power</option>
                <option value="22">22 kW+</option>
                <option value="50">50 kW+</option>
                <option value="100">100 kW+</option>
              </select>
            </label>
            <label>
              Network
              <select
                aria-label="Network" value={filters.operator}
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
              />{" "}
              Hide reported unavailable
            </label>
          </div>
        )}
        <div className="charging-workspace-heading">
          <div>
            <h3>
              <MapPin size={17} />
              {point.name}
            </h3>
            <p>
              {native
                ? loading
                  ? "Loading station directory…"
                  : `${stations.length} station${stations.length === 1 ? "" : "s"} within ${radius} km · straight-line distance`
                : "Explore stations and open a marker for provider details"}
            </p>
          </div>
          {config?.mode === 'native' && providerMode && <button type="button" className="charging-secondary" onClick={() => { setProviderMode(false); setRetry(r => r + 1); }}>Try station list</button>}
          {native && (
            <div
              className="charging-view-toggle"
              role="group"
              aria-label="Charging view"
            >
              <button
                type="button"
                aria-pressed={mobileView === "map"}
                onClick={() => setMobileView("map")}
              >
                Map
              </button>
              <button
                type="button"
                aria-pressed={mobileView === "list"}
                onClick={() => setMobileView("list")}
              >
                List
              </button>
            </div>
          )}
        </div>
        {data?.stale && (
          <p className="charging-notice" role="status">
            {data.notice} Saved {displayDate(data.fetchedAt)}.
          </p>
        )}
        {error && (
          <div className="charging-notice" role="alert">
            <p>{error}</p>
            <button
              className="charging-secondary"
              type="button"
              onClick={() => { setProviderMode(false); setRetry((r) => r + 1); }}
            >
              <RefreshCw size={15} /> Retry station list
            </button>
            <button
              className="charging-secondary"
              type="button"
              onClick={() => { setProviderMode(true); setError(""); }}
            >
              Use provider map
            </button>
          </div>
        )}
        <div
          className={`charging-workspace ${native ? "is-native" : "is-embedded"}`}
          data-mobile-view={mobileView}
        >
          {native && (
            <div
              className="charging-list"
              aria-label="Charging station results"
              aria-busy={loading}
            >
              {loading ? (
                <p role="status">Fetching station details…</p>
              ) : !stations.length ? (
                <div className="charging-empty">
                  <Plug size={27} />
                  <h4>No matching stations reported</h4>
                  <p>
                    Try a wider radius or reset filters. An empty directory
                    result does not mean there are no chargers in the area.
                  </p>
                  <button
                    className="charging-secondary"
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                stations.map((station, index) => {
                  const powers = matchingConnections(station, filters)
                      .map((c) => c.powerKw)
                      .filter(Boolean),
                    maxPower = powers.length ? Math.max(...powers) : null;
                  return (
                    <button
                      className={`charging-station-card ${selected?.id === station.id ? "is-selected" : ""}`}
                      type="button"
                      key={station.id}
                      onClick={() => pick(station.id)}
                      aria-pressed={selected?.id === station.id}
                    >
                      <span className="charging-card-top">
                        <span className="charging-card-number">
                          {index + 1}
                        </span>
                        <span>
                          {Number.isFinite(station.distanceKm)
                            ? `${station.distanceKm} km away`
                            : "Distance unavailable"}
                        </span>
                      </span>
                      <strong>{station.name}</strong>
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
                          {station.operator || "Network not reported"}
                        </span>
                      </span>
                      <span className={`charging-status ${station.status}`}>
                        {STATUS[station.status] || STATUS.unknown}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
          <div className="charging-map-panel">
            {!ready || !config ? (
              <div className="charging-map-placeholder" role="status">
                {ready
                  ? "Loading charging map…"
                  : "Charging map loads when this section is in view."}
              </div>
            ) : native ? (
              <Suspense
                fallback={
                  <div className="charging-map-placeholder" role="status">
                    Loading map…
                  </div>
                }
              >
                <ChargingMap
                  point={point}
                  stations={stations}
                  selectedId={selected?.id}
                  onSelect={pick}
                />
              </Suspense>
            ) : canEmbed === null ? (
              <div className="charging-map-placeholder" role="status">Checking map support…</div>
            ) : !canEmbed ? (
              <div className="charging-map-placeholder charging-provider-unavailable" role="status">
                <div><MapPin size={30}/><h4>Interactive map unavailable in this browser</h4>
                <p>This provider map needs WebGL. You can still search stations in Maps and use the charging-time planner below.</p>
                <a className="charging-primary" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`EV charging stations near ${point.lat},${point.lon}`)}`} target="_blank" rel="noopener noreferrer">Search stations in Maps <ArrowUpRight size={16}/></a></div>
              </div>
            ) : (
              <iframe
                key={mapUrl}
                title="Open Charge Map charging stations in India"
                src={mapUrl}
                loading="lazy"
                allow="geolocation"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
            <div className="charging-map-caption">
              <span>
                {native
                  ? "Use + / − to zoom · select a pin or station"
                  : "Station markers and details supplied by Open Charge Map"}
              </span>
              <a
                href={mapUrl.replace("mode=embedded&", "")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open full map <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </div>
        <div className="charging-information-grid">
          {native && selected ? (
            <StationDetails
              station={selected}
              connection={connection}
              onConnectionChange={setConnectionId}
            />
          ) : (
            <article className="charging-guide">
              <span className="charging-small-label">BEFORE YOU PLUG IN</span>
              <h3>
                A little planning.
                <br />A smoother journey.
              </h3>
              <div>
                <Plug size={20} />
                <p>
                  <strong>Match your connector.</strong> Check your vehicle’s
                  plug and supported AC/DC power.
                </p>
              </div>
              <div>
                <ShieldCheck size={20} />
                <p>
                  <strong>Check the operator.</strong> Confirm access, tariff
                  and working condition on the station’s source record or
                  operator website.
                </p>
              </div>
              <div>
                <Info size={20} />
                <p>
                  <strong>Directory information, not live occupancy.</strong> A
                  station on the map may be busy or temporarily unavailable.
                </p>
              </div>
              <a
                href={mapUrl.replace("mode=embedded&", "")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Browse station details <ArrowUpRight size={16} />
              </a>
            </article>
          )}
          <ChargingEstimator connection={native ? connection : null} />
        </div>
        <p className="charging-footer-note">
          Station data:{" "}
          <a
            href="https://openchargemap.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Charge Map
          </a>{" "}
          and its credited providers.{" "}
          {data?.fetchedAt
            ? `Directory fetched ${displayDate(data.fetchedAt)}. `
            : ""}
          Location search © OpenStreetMap contributors. Coverage and reported
          details vary. Missing hours, tariffs or uptime are shown as
          unreported; contact the operator for current conditions.
          {data?.truncated
            ? " Results are limited to 100 nearby records; narrow the search radius."
            : ""}
        </p>
      </div>
    </section>
  );
}
