import { useEffect } from "react";

import {
    MapContainer,
    TileLayer,
    Circle,
    CircleMarker,
    useMap,
    useMapEvents,
} from "react-leaflet";

import {
    MapPin,
    MousePointer2,
    Info,
} from "lucide-react";

import "leaflet/dist/leaflet.css";
import "./RiskZoneMapSelector.css";

// Default demo monitoring area
const DEFAULT_CENTER = [6.46, 81.045];
const DEFAULT_ZOOM = 12;

// Maximum radius supported by this map preview
const MAX_PREVIEW_RADIUS = 1000000;

const RISK_COLORS = {
    High: "#dc2626",
    Medium: "#f59e0b",
    Low: "#16a34a",
};

// Handle map location selection
function MapClickHandler({
                             onLocationChange,
                             disabled,
                         }) {
    useMapEvents({
        click(event) {
            if (disabled) return;

            const location = event.latlng.wrap();

            const latitude = Number(
                location.lat.toFixed(6)
            );

            const longitude = Number(
                location.lng.toFixed(6)
            );

            if (
                latitude < -90 ||
                latitude > 90 ||
                longitude < -180 ||
                longitude > 180
            ) {
                return;
            }

            onLocationChange(
                latitude,
                longitude
            );
        },
    });

    return null;
}

// Update map position when coordinates change
function MapPositionUpdater({
                                latitude,
                                longitude,
                            }) {
    const map = useMap();

    useEffect(() => {
        if (
            latitude === null ||
            longitude === null
        ) {
            return;
        }

        const center = [latitude, longitude];

        map.panTo(center, {
            animate: false,
        });

    }, [map, latitude, longitude]);

    return null;
}

// Fix map resizing inside the form modal
function MapResizeHandler() {
    const map = useMap();

    useEffect(() => {
        const container = map.getContainer();

        let frameId;

        const refreshSize = () => {
            cancelAnimationFrame(frameId);

            frameId = requestAnimationFrame(() => {
                if (
                    container.clientWidth > 0 &&
                    container.clientHeight > 0
                ) {
                    map.invalidateSize({
                        pan: false,
                    });
                }
            });
        };

        refreshSize();

        const observer = new ResizeObserver(
            refreshSize
        );

        observer.observe(container);

        return () => {
            observer.disconnect();
            cancelAnimationFrame(frameId);
        };

    }, [map]);

    return null;
}

function RiskZoneMapSelector({
                                 latitude,
                                 longitude,
                                 radius,
                                 riskLevel,
                                 onLocationChange,
                                 disabled = false,
                             }) {
    const lat = Number(latitude);
    const lng = Number(longitude);
    const radiusMeters = Number(radius);

    // Validate selected coordinates
    const hasValidLocation =
        String(latitude ?? "").trim() !== "" &&
        String(longitude ?? "").trim() !== "" &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;

    // Validate radius
    const hasValidRadius =
        Number.isFinite(radiusMeters) &&
        radiusMeters > 0;

    const canPreviewRadius =
        hasValidRadius &&
        radiusMeters <= MAX_PREVIEW_RADIUS;

    const position = hasValidLocation
        ? [lat, lng]
        : DEFAULT_CENTER;

    const zoneColor =
        RISK_COLORS[riskLevel] ||
        RISK_COLORS.Medium;

    return (
        <section className="rz-map-selector">

            {/* Map header */}
            <div className="rz-map-selector-header">

                <div className="rz-map-selector-title">
                    <MapPin size={18} />
                    <h3>Select Zone Location</h3>
                </div>

                <span
                    className={
                        `rz-map-location-status ${
                            hasValidLocation
                                ? "selected"
                                : "pending"
                        }`
                    }
                >
          {hasValidLocation
              ? "Location selected"
              : "No location selected"}
        </span>

            </div>

            <p className="rz-map-instruction">
                <MousePointer2 size={15} />

                Click anywhere on the map to select
                the center of the risk zone.
            </p>

            {/* Interactive map */}
            <div className="rz-map-wrapper">

                <MapContainer
                    center={position}
                    zoom={DEFAULT_ZOOM}
                    scrollWheelZoom={false}
                    doubleClickZoom={false}
                    className="rz-location-map"
                >

                    <TileLayer
                        attribution={
                            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        }
                        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    <MapClickHandler
                        onLocationChange={onLocationChange}
                        disabled={disabled}
                    />

                    <MapPositionUpdater
                        latitude={
                            hasValidLocation ? lat : null
                        }
                        longitude={
                            hasValidLocation ? lng : null
                        }
                    />

                    <MapResizeHandler />

                    {/* Radius circle */}
                    {hasValidLocation &&
                        canPreviewRadius && (
                            <Circle
                                center={[lat, lng]}
                                radius={radiusMeters}
                                interactive={false}
                                pathOptions={{
                                    color: zoneColor,
                                    fillColor: zoneColor,
                                    fillOpacity: 0.18,
                                    weight: 2,
                                }}
                            />
                        )}

                    {/* Selected center point */}
                    {hasValidLocation && (
                        <CircleMarker
                            center={[lat, lng]}
                            radius={7}
                            interactive={false}
                            pathOptions={{
                                color: "#ffffff",
                                fillColor: zoneColor,
                                fillOpacity: 1,
                                weight: 3,
                            }}
                        />
                    )}

                </MapContainer>

            </div>

            {/* Selected location information */}
            {hasValidLocation && (
                <div className="rz-map-coordinate-info">

                    <div>
                        <span>Latitude</span>
                        <strong>
                            {lat.toFixed(6)}
                        </strong>
                    </div>

                    <div>
                        <span>Longitude</span>
                        <strong>
                            {lng.toFixed(6)}
                        </strong>
                    </div>

                    <div>
                        <span>Radius</span>

                        <strong>
                            {hasValidRadius
                                ? `${radiusMeters.toLocaleString()} m`
                                : "Not configured"}
                        </strong>
                    </div>

                </div>
            )}

            {/* Risk level legend */}
            <div className="rz-map-legend">
        <span
            className="rz-map-color-dot"
            style={{
                backgroundColor: zoneColor,
            }}
        />

                <span>
          {riskLevel || "Medium"} Risk Zone
        </span>
            </div>

            {hasValidLocation &&
                !hasValidRadius && (
                    <p className="rz-map-note">
                        <Info size={15} />
                        Enter a valid positive radius
                        to display the zone boundary.
                    </p>
                )}

            {hasValidRadius &&
                !canPreviewRadius && (
                    <p className="rz-map-note">
                        <Info size={15} />
                        Radius exceeds the map preview
                        limit of 1,000 km.
                    </p>
                )}

            <p className="rz-map-note">
                <Info size={15} />

                Boundary preview for simulated
                GPS monitoring only.
            </p>

        </section>
    );
}

export default RiskZoneMapSelector;