import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
export default function ChargingMap({ point, stations, selectedId, onSelect }) {
  const node = useRef(null),
    map = useRef(null),
    markers = useRef(new Map()),
    onSelectRef = useRef(onSelect),
    viewRef = useRef({ point, stations, selectedId });
  const [tileError, setTileError] = useState(false);
  onSelectRef.current = onSelect;
  viewRef.current = { point, stations, selectedId };
  useEffect(() => {
    const instance = L.map(node.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      // Tile maps remain usable on phones without WebGL/GPU support.
      preferCanvas: false,
    }).setView([point.lat, point.lon], 12);
    map.current = instance;
    instance.attributionControl.setPosition("bottomleft");
    const credit = document.createElement("span");
    const osm = document.createElement("a");
    osm.href = "https://www.openstreetmap.org/copyright";
    osm.textContent = "© OpenStreetMap contributors";
    osm.target = "_blank";
    osm.rel = "noopener noreferrer";
    credit.append(osm);
    const provider = import.meta.env.REACT_APP_CHARGING_TILE_PROVIDER;
    if (provider) {
      credit.append(" · ");
      const link = document.createElement("a");
      link.textContent = provider;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      try {
        const url = new URL(import.meta.env.REACT_APP_CHARGING_TILE_CREDIT_URL);
        if (url.protocol === "https:") link.href = url.href;
      } catch {}
      credit.append(link);
    }
    const tiles = L.tileLayer(
      import.meta.env.REACT_APP_CHARGING_TILE_URL ||
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 18,
        attribution: credit.innerHTML,
        referrerPolicy: "strict-origin-when-cross-origin",
      },
    ).addTo(instance);
    let failedTiles = 0;
    tiles.on("loading", () => {
      failedTiles = 0;
    });
    tiles.on("tileerror", () => {
      failedTiles++;
    });
    tiles.on("load", () => setTileError(failedTiles > 0));
    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            if (!node.current?.clientWidth || !node.current?.clientHeight)
              return;
            instance.invalidateSize({ animate: false });
            const current = viewRef.current;
            const target =
              current.stations.find((s) => s.id === current.selectedId) ||
              current.point;
            instance.setView([target.lat, target.lon], instance.getZoom(), {
              animate: false,
            });
          })
        : null;
    observer?.observe(node.current);
    return () => {
      observer?.disconnect();
      instance.remove();
      map.current = null;
      markers.current.clear();
    };
  }, []);
  useEffect(() => {
    map.current?.setView([point.lat, point.lon], 12, { animate: false });
  }, [point.lat, point.lon]);
  useEffect(() => {
    if (
      !map.current ||
      !node.current?.clientWidth ||
      !node.current?.clientHeight
    )
      return;
    if (stations.length) {
      const bounds = L.latLngBounds(stations.map((s) => [s.lat, s.lon]));
      bounds.extend([point.lat, point.lon]);
      map.current.fitBounds(bounds, {
        padding: [35, 35],
        maxZoom: 14,
        animate: false,
      });
    }
  }, [stations, point.lat, point.lon]);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    markers.current.forEach((marker) => instance.removeLayer(marker));
    markers.current.clear();
    stations.forEach((station, index) => {
      const element = document.createElement("span");
      element.textContent = String(index + 1);
      const marker = L.marker([station.lat, station.lon], {
        icon: L.divIcon({
          className: `charging-pin ${station.id === viewRef.current.selectedId ? "is-selected" : ""}`,
          html: element,
          iconSize: [32, 38],
          iconAnchor: [16, 38],
        }),
        title: station.name,
        keyboard: true,
        alt: `Show ${station.name}`,
      }).addTo(instance);
      const tooltip = document.createElement("span");
      tooltip.textContent = station.name;
      marker.bindTooltip(tooltip);
      marker.on("click", () => onSelectRef.current(station.id));
      markers.current.set(station.id, marker);
    });
  }, [stations]);
  useEffect(() => {
    markers.current.forEach((marker,id) => {
      marker.getElement()?.classList.toggle("is-selected", id === selectedId);
      marker.setZIndexOffset(id === selectedId ? 1000 : 0);
    });
  }, [selectedId, stations]);
  useEffect(() => {
    const marker = markers.current.get(selectedId);
    if (
      marker &&
      map.current &&
      node.current?.clientWidth &&
      node.current?.clientHeight &&
      !map.current.getBounds().contains(marker.getLatLng())
    )
      map.current.panTo(marker.getLatLng(), { animate: false });
  }, [selectedId, stations]);
  return (
    <div className="charging-map-canvas">
      <div
        ref={node}
        className="charging-leaflet"
        role="region"
        aria-label="Charging station map"
      />
      {tileError && (
        <p className="charging-tile-error" role="status">
          Some map tiles could not load. Station list and directions still work.
        </p>
      )}
    </div>
  );
}
