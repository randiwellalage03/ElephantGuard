import { useState, useEffect, useCallback } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  Circle,
  useMap,
} from "react-leaflet";
import { RefreshCw, MapPin, Route } from "lucide-react";
import L from "leaflet";
import { apiFetch } from "../services/apiClient";

import "leaflet/dist/leaflet.css";
import "./TrackingMap.css";

import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

const defaultIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const API_BASE = "http://localhost:5000/api/locations";

function FitHistoryBounds({ points }) {
  const map = useMap();

  useEffect(() => {
    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [40, 40],
        maxZoom: 14,
      });
    } else if (points.length === 1) {
      map.setView(points[0], 13);
    }
  }, [map, points]);

  return null;
}

function TrackingMap() {
  const [locations, setLocations] = useState([]);
  const [riskZones, setRiskZones] = useState([]);
  const [riskZonesError, setRiskZonesError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchLocations = useCallback(async () => {
    const response = await apiFetch(`${API_BASE}/latest`);

    if (!response.ok) {
      throw new Error("Failed to fetch GPS locations");
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Invalid GPS locations response");
    }

    setLocations(data);
  }, []);

  const fetchHistory = useCallback(async (elephantId) => {
    if (!elephantId) {
      setHistory([]);
      return;
    }

    setHistoryLoading(true);

    try {
      const response = await apiFetch(
        `${API_BASE}/history/${elephantId}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch GPS history");
      }

      const data = await response.json();

      if (!Array.isArray(data.locations)) {
        throw new Error("Invalid GPS history response");
      }

      setHistory(data.locations);
      setError("");
    } catch (err) {
      setHistory([]);
      setError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialLocations() {
      try {
        const response = await apiFetch(`${API_BASE}/latest`);

        if (!response.ok) {
          throw new Error("Failed to fetch GPS locations");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid GPS locations response");
        }

        if (!cancelled) {
          setLocations(data);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitialLocations();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    fetchHistory(selectedId);
  }, [selectedId, fetchHistory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");

    try {
      await fetchLocations();

      if (selectedId) {
        await fetchHistory(selectedId);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const isValidPoint = (item) => {
    const lat = Number(item.latitude);
    const lng = Number(item.longitude);

    return (
      item.latitude !== null &&
      item.longitude !== null &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  };

  const validLocations = locations.filter(isValidPoint);
  const validHistory = history.filter(isValidPoint);

  const pathPoints = validHistory.map((item) => [
    Number(item.latitude),
    Number(item.longitude),
  ]);

  const selectedElephant = validLocations.find(
    (item) => String(item.elephant_id) === selectedId
  );

  useEffect(() => {
    let cancelled = false;

    const fetchRiskZones = async () => {
      try {
        const response = await apiFetch(
            "http://localhost:5000/api/risk-zones?active_only=true"
        );

        if (!response.ok) {
          throw new Error("Failed to fetch risk zones");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid risk zones response");
        }

        if (!cancelled) {
          setRiskZones(data);
          setRiskZonesError("");
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Risk zones error:", error);
          setRiskZonesError(error.message);
        }
      }
    };

    fetchRiskZones();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="tracking-map-page">
      <div className="tracking-map-header">
        <div>
          <h1>GPS Tracking Map</h1>
          <p>Monitor elephant locations and movement history</p>
        </div>

        <button
          className="refresh-locations-btn"
          onClick={handleRefresh}
          disabled={loading || refreshing}
        >
          <RefreshCw size={17} />
          {refreshing ? "Refreshing..." : "Refresh Locations"}
        </button>
      </div>

      <div className="tracking-map-info">
        <MapPin size={18} />
        <span>
          {validLocations.length} elephants with GPS locations
        </span>
      </div>

      <div className="tracking-history-controls">
        <div>
          <label htmlFor="elephant-history-select">
            <Route size={17} />
            Elephant Movement History
          </label>

          <select
            id="elephant-history-select"
            value={selectedId}
            onChange={(e) => {
              setHistory([]);
              setSelectedId(e.target.value);
            }}
          >
            <option value="">Select an elephant</option>

            {validLocations.map((elephant) => (
              <option
                key={elephant.elephant_id}
                value={elephant.elephant_id}
              >
                {elephant.elephant_name}
              </option>
            ))}
          </select>
        </div>

        <div className="history-count">
          {historyLoading
            ? "Loading history..."
            : `${validHistory.length} GPS history points`}
        </div>
      </div>

      {error && (
        <p className="tracking-map-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p>Loading GPS locations...</p>
      ) : (
        <>
          <div className="risk-zone-legend">
            <strong>Risk Zones</strong>

            <span>
              <i className="risk-dot risk-high"></i>
              High Risk
            </span>

            <span>
              <i className="risk-dot risk-medium"></i>
              Medium Risk
            </span>

            <span>
              <i className="risk-dot risk-low"></i>
              Low Risk
            </span>
          </div>

        {riskZonesError && (
          <p className="tracking-map-error" role="alert">
            Risk zones: {riskZonesError}
          </p>
        )}

          <div className="tracking-map-wrapper">
          <MapContainer
            center={[6.47, 81.05]}
            zoom={12}
            scrollWheelZoom={true}
            style={{ height: "100%", width: "100%" }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

          {riskZones
            .filter((zone) => {
              const lat = Number(zone.latitude);
              const lng = Number(zone.longitude);
              const radius = Number(zone.radius_meters);

              return (
                zone.latitude != null &&
                zone.longitude != null &&
                zone.radius_meters != null &&
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                Number.isFinite(radius) &&
                lat >= -90 &&
                lat <= 90 &&
                lng >= -180 &&
                lng <= 180 &&
                radius > 0
              );
            })
            .map((zone) => {
              const color =
                zone.risk_level?.toLowerCase() === "high"
                  ? "#dc2626"
                  : zone.risk_level?.toLowerCase() === "medium"
                  ? "#f59e0b"
                  : "#16a34a";

              return (
                <Circle
                  key={zone.id}
                  center={[
                    Number(zone.latitude),
                    Number(zone.longitude),
                  ]}
                  radius={Number(zone.radius_meters)}
                  pathOptions={{
                    color: color,
                    fillColor: color,
                    fillOpacity: 0.2,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <strong>{zone.name}</strong>
                    <p>
                      Risk Level: {zone.risk_level}
                      <br />
                      Radius: {zone.radius_meters} meters
                    </p>
                    <small>Simulated risk zone</small>
                  </Popup>
                </Circle>
              );
            })}

            {validLocations.map((elephant) => (
              <Marker
                key={elephant.elephant_id}
                icon={defaultIcon}
                position={[
                  Number(elephant.latitude),
                  Number(elephant.longitude),
                ]}
              >
                <Popup>
                  <strong>{elephant.elephant_name}</strong>
                  <p>
                    Latitude: {elephant.latitude}
                    <br />
                    Longitude: {elephant.longitude}
                  </p>
                  <small>
                    Last recorded:{" "}
                    {new Date(
                      elephant.recorded_at
                    ).toLocaleString()}
                  </small>
                  <p>
                    <small>Stored GPS record — not live</small>
                  </p>
                </Popup>
              </Marker>
            ))}

            {selectedId && pathPoints.length >= 2 && (
              <Polyline
                positions={pathPoints}
                pathOptions={{
                  color: "#e67e22",
                  weight: 5,
                  opacity: 0.9,
                }}
              />
            )}

            {selectedId &&
              validHistory.map((point, index) => (
                <CircleMarker
                  key={point.id}
                  center={[
                    Number(point.latitude),
                    Number(point.longitude),
                  ]}
                  radius={6}
                  pathOptions={{
                    color: "#b45309",
                    fillColor: "#f59e0b",
                    fillOpacity: 1,
                  }}
                >
                  <Popup>
                    <strong>
                      {selectedElephant?.elephant_name ||
                        "Elephant"}
                    </strong>
                    <p>History Point {index + 1}</p>
                    <p>
                      {Number(point.latitude).toFixed(5)},{" "}
                      {Number(point.longitude).toFixed(5)}
                    </p>
                    <small>
                      {new Date(
                        point.recorded_at
                      ).toLocaleString()}
                    </small>
                  </Popup>
                </CircleMarker>
              ))}

            {selectedId && pathPoints.length > 0 && (
              <FitHistoryBounds points={pathPoints} />
            )}
          </MapContainer>
          </div>
        </>
      )}

      {selectedId && !historyLoading && (
        <p className="tracking-history-note">
          {validHistory.length >= 2
            ? `Showing ${validHistory.length} recorded GPS points for ${
                selectedElephant?.elephant_name || "selected elephant"
              }.`
            : "Not enough GPS history to draw a movement path."}
        </p>
      )}

      {selectedId && (
        <div className="gps-timeline-card">
          <div className="gps-timeline-header">
            <h2>
              {selectedElephant?.elephant_name || "Elephant"} -
              GPS Location History
            </h2>

            <span className="gps-timeline-count">
              {validHistory.length} GPS Points
            </span>
          </div>

          {historyLoading ? (
            <p>Loading GPS history...</p>
          ) : validHistory.length === 0 ? (
            <p>No GPS history available.</p>
          ) : (
            <div className="gps-timeline">
              {validHistory.map((point, index) => (
                <div className="gps-timeline-item" key={point.id}>
                  <div className="gps-timeline-marker">
                    {index + 1}
                  </div>

                  <div className="gps-timeline-content">
                    <strong>
                      {new Date(point.recorded_at).toLocaleString()}
                    </strong>

                    <p>
                      Latitude: {Number(point.latitude).toFixed(5)}
                      <br />
                      Longitude: {Number(point.longitude).toFixed(5)}
                    </p>

                    <small>
                      GPS Record ID: {point.id}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="tracking-history-disclaimer">
        Demo GPS history. Lines connect recorded coordinates
        and do not confirm the actual route travelled.
      </p>
    </div>
  );
}

export default TrackingMap;