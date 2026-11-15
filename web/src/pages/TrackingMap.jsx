import { useEffect, useState, useCallback } from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { RefreshCw, MapPin } from "lucide-react";
import L from "leaflet";

import "leaflet/dist/leaflet.css";
import "./TrackingMap.css";

// Fix Leaflet marker icons in Vite
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const API_URL = "http://localhost:5000/api/locations/latest";

function TrackingMap() {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchLocations = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to fetch GPS locations");
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Invalid GPS response");
      }

      setLocations(data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const validLocations = locations.filter((location) => {
    const lat = Number(location.latitude);
    const lng = Number(location.longitude);

    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  });

  return (
    <div className="tracking-map-page">
      <div className="tracking-map-header">
        <div>
          <h1>GPS Tracking Map</h1>
          <p>Monitor elephant GPS locations</p>
        </div>

        <button
          className="refresh-locations-btn"
          onClick={() => fetchLocations(true)}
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

      {error && (
        <p className="tracking-map-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p>Loading GPS locations...</p>
      ) : (
        <>
          {validLocations.length === 0 && (
            <p>No GPS locations available.</p>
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

              {validLocations.map((elephant) => (
                <Marker
                  key={elephant.elephant_id}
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
                      {new Date(elephant.recorded_at).toLocaleString()}
                    </small>

                    <p>
                      <small>
                        Stored GPS record — not necessarily live
                      </small>
                    </p>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </>
      )}
    </div>
  );
}

export default TrackingMap;