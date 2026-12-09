# Showroom charging finder

The customer website replaces software plan cards with **Charging stations**. Old `/subscribe/:planCode` links redirect to the finder. Existing billing code and database records are preserved for a separate future owner product; the customer page does not initiate software checkout.

## Compact map and data modes

The finder always uses the showroom's blue Leaflet interface. It never embeds the Open Charge Map application, account screens, vendor navigation or WebGL UI. The desktop workspace is 350px tall (370px on large screens), with a scrollable station list beside the map. At 600px and below it becomes a 300px Map/List switcher. Station specifications appear below the workspace. Advanced filters and the charging-time planner start collapsed; all controls support keyboard input.

- **Saved OCM fallback:** real, attributed India records are read from `backend/data/charging-directory.json`. This bundled fallback is the official OCM country export at commit `8e3bedca48ca94807d96b2f5e7ee02cffe63ae54`, exported **22 April 2026**. It contains 1,871 coordinate-valid contributor records under CC BY 4.0. It is explicitly labelled **Saved directory** with its export date. It is incomplete, may be old, and is not a live network feed. This adapter makes no OCM provider request without its key. The broader keyless directory described below is enabled independently. Preset city search also works without a geocoding request.
- **With your own `OPENCHARGEMAP_API_KEY` in `backend/.env`:** the same interface requests the provider directory. Obtain your own key at https://openchargemap.org/profile (My apps). Keep it on the server and restart `npm start`. Successful responses are cached for 15 minutes; concurrent identical searches share one fetch. On provider failure, a previous in-process response is used for up to 24 hours with its original retrieval time and stale notice, then the dated bundled directory is used. A valid empty provider result remains empty; it is not replaced by old records.
- The API is bounded to India, a maximum 50km radius and 100 OCM records, with `opendata=true`. Exact straight-line distance is checked before display rounding. Attribution and per-record license details are retained. Directory export time, API retrieval time and source verification time remain separate.

**No live free/busy, measured uptime, guaranteed working condition or inferred opening hours are advertised.** OCM `IsOperational` is labelled **Reported operational**, never **Available now**. Missing hours and tariffs are clearly unreported. Confirm current conditions and compatibility through the source record/operator before travelling. A licensed operator feed is needed before selling live occupancy or an availability guarantee.

Official integration/export documentation: https://openchargemap.org/develop/api and https://github.com/openchargemap/ocm-export .

### Refresh the saved fallback

Clone or update the official export, then run from this repository:

```sh
git clone --depth 1 https://github.com/openchargemap/ocm-export.git ../ocm-export
node scripts/import-charging-directory.cjs ../ocm-export
node --test backend/test/chargingStations.test.js
```

For later refreshes, update the existing export checkout instead of cloning again. The importer checks the official origin, unchanged source files, India country ID, coordinate bounds, contributor provider ID 1 and its reviewed CC BY 4.0 license. It resolves reference IDs, normalizes power precision, and preserves source IDs/dates/links. It excludes unsupported licenses and invalid coordinates; no geocoding or invented replacement coordinates are used. The snapshot manifest credits the contributors and declares the adaptations. Review and commit the refreshed snapshot; API keys and runtime data are never included. Revisit the on-screen date/coverage before a sales demo.

## Charging-time planning

The customer enters usable battery kWh, starting/target percentage, charger kW, AC/DC and the vehicle's supported input limit. Defaults are labelled examples. Battery energy is `usable kWh × (target − start) / 100`. Time is based on the smaller of charger kW and vehicle limit. Planning allowances are 1.10–1.25 times ideal for AC, 1.15–1.50 for DC up to 80%, and 1.35–2.00 for DC targets above 80%. These are declared heuristic allowances, not a fitted OEM charge curve or a guarantee. They exclude queues and can underestimate cold-battery, shared-power and high-state-of-charge taper. No network tariff is invented or used to bill a customer.

## Search and mapping services

This is an explicit-submit, low-traffic showroom station finder, not a generic geocoding service. The preset cities use local city-centre coordinates. Other city/PIN searches use a single-instance server-side Nominatim queue, at least 1100ms between requests, an identifying User-Agent, bounded pending work and a seven-day in-memory cache. There is no external autocomplete, bulk download, polling or background geolocation. Requests may send the entered city/PIN to the geocoding service. **Nominatim's usage policy must be reviewed by the operator:** https://operations.osmfoundation.org/policies/nominatim/ . Its public service is limited to an aggregate 1 request/second per application, explicit user-triggered searches, attribution and moderate use. For multiple instances/shared deployments, replace `CHARGING_GEOCODER_URL` with a managed or self-hosted compatible HTTPS endpoint and enforce an aggregate limit; separate per-process queues alone do not meet the application-wide limit.

Leaflet is loaded only when the section is near the viewport. Native map code is a separate lazy chunk. The map uses https://tile.openstreetmap.org/{z}/{x}/{y}.png by default, visible OSM attribution, browser caching and an origin Referer. No bulk tile fetch/prefetch/offline download is implemented. **OSM's public tile service has no SLA:** follow https://operations.osmfoundation.org/policies/tiles/ . Before selling an uptime-backed deployment, configure a suitable managed/self-hosted basemap with `REACT_APP_CHARGING_TILE_URL` and preserve its required attribution; set its extra credit using `REACT_APP_CHARGING_TILE_PROVIDER` and `REACT_APP_CHARGING_TILE_CREDIT_URL`.

Geolocation is optional and requested only on **Near me**. LAN HTTP on phones cannot use secure geolocation; city/PIN search remains available. Use HTTPS for deployed geolocation and microphone access. Choosing another city or leaving the page invalidates pending location callbacks.

## Maintenance and validation

Keep external providers behind the adapter in `backend/services/chargingStations.js`. Do not merge station operational status, metadata edit time, verification time and live occupancy into one misleading badge. Do not store keys in the frontend or commit env files. Run `npm run verify` and `npm run test:e2e` after relevant changes. Browser tests cover both synthetic interaction cases and actual bundled Indore records at phone/tablet/laptop widths, including no-WebGL, failed tiles and provider outages. A basemap smoke test requests only visible OSM tiles. These checks do not prove current operator availability or replace physical-phone acceptance testing. The key-authenticated provider feed requires a separate deployment smoke test with your own credentials.

## Broader keyless India coverage (9 December 2026)

`backend/services/chargingCoverage.js` adds the independent India EV Charging Stations API at https://ev-charging-stations-api.vercel.app. It republishes BEE's **26 October 2025** public list with attribution; it is not an official government API or a current occupancy feed. No Google account/key is required. OCM remains a separate source/fallback. Set `CHARGING_INDIA_DIRECTORY_ENABLED=false` in backend/.env to disable the additional provider. No user credentials, phone numbers or chat history are sent; searches send the approximate coordinate and radius.

Listings keep source links, original listing date and retrieval date separate. Provider power is per gun (a 10kW Bharat AC001 cabinet may offer 3.3kW per gun); unknown rates/hours/status remain unknown. Unreadable PDF addresses are disclosed instead of displayed as gibberish. Vehicle filters use explicit reported categories; unknown categories remain in All vehicles. Records from different operators can share coordinates; counts are directory records, not a promise of unique physical sites or completeness.

The adapter fetches at most five pages of 100 records, caps combined records at 600, validates coordinates and body sizes, shares concurrent identical requests, caches for one hour and uses a maximum 24-hour dated stale fallback. One search has a nine-second total time budget; a per-process cap of 80 provider requests/15 minutes and three active searches reduces load below the published 100/15-minute budget. Failed searches have a one-minute retry cooldown. Dense-city searches show a result-limit notice; reduce the radius. Multiple app instances need shared throttling or their own contracted/self-hosted directory.

Public endpoint observations on 9 December 2026 IST: Indore 20km query returned 57 records (35 car-capable records); Delhi 1,901 and Bengaluru 4,263 total matches, each paginated. These are the provider's historical records, not physically verified stations today. BEE publishes no explicit licence for the source PDF; this independent API states republication with attribution. Its availability, data rights and support arrangements need commercial review before customer rollout. No copy of the full external dataset is redistributed here.

The VDYUT operator documentation advertises public real-time OCPI access, but the attempted public Locations request returned HTTP 403 in this environment. No bypass, fabricated live status, or dependency on this unavailable feed was added. Genuine current free/busy service across India still requires authorised operator coverage.
