import { useEffect } from "react";

import {
    MapContainer,
    TileLayer,
    CircleMarker,
    Popup,
    useMap,
    useMapEvents,
} from "react-leaflet";

import {
    MapPin,
    MousePointer2,
    Info,
} from "lucide-react";

import "leaflet/dist/leaflet.css";
import "./SightingLocationMap.css";

const DEFAULT_CENTER = [7.5, 80.5];
const DEFAULT_ZOOM = 12;

const STATUS_COLORS = {
    Pending: "#f59e0b",
    Verified: "#16a34a",
    Dismissed: "#dc2626",
};

const GROUP_COLOR = "#2563eb";

// Validate coordinates
function getPosition(latitude, longitude) {
    if (
        latitude == null ||
        longitude == null ||
        String(latitude).trim() === "" ||
        String(longitude).trim() === ""
    ) {
        return null;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
    ) {
        return null;
    }

    return [lat, lng];
}

// Group sightings with identical coordinates
function groupSightings(sightings) {
    const groups = new Map();

    sightings.forEach((sighting) => {
        const position = getPosition(
            sighting.latitude,
            sighting.longitude
        );

        if (!position) return;

        const key = position.join(",");

        if (!groups.has(key)) {
            groups.set(key, {
                key,
                position,
                records: [],
            });
        }

        groups.get(key).records.push(sighting);
    });

    return Array.from(groups.values());
}

// Handle click-to-select coordinates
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

            if (!getPosition(latitude, longitude)) {
                return;
            }

            onLocationChange?.(
                latitude,
                longitude
            );
        },
    });

    return null;
}

// Update map center or fit visible sightings
function MapViewport({
                         mode,
                         latitude,
                         longitude,
                         positionsKey,
                     }) {
    const map = useMap();

    useEffect(() => {
        if (mode === "select") {
            const position = getPosition(
                latitude,
                longitude
            );

            if (position) {
                map.panTo(position, {
                    animate: false,
                });
            }

            return;
        }

        const positions = JSON.parse(positionsKey);

        if (positions.length === 0) {
            map.setView(
                DEFAULT_CENTER,
                DEFAULT_ZOOM
            );

        } else if (positions.length === 1) {
            map.setView(
                positions[0],
                DEFAULT_ZOOM
            );

        } else {
            map.fitBounds(positions, {
                padding: [30, 30],
                maxZoom: DEFAULT_ZOOM,
                animate: false,
            });
        }

    }, [
        map,
        mode,
        latitude,
        longitude,
        positionsKey,
    ]);

    return null;
}

// Handle resizing inside the dialog and page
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

function SightingLocationMap({
                                 mode = "overview",
                                 sightings = [],
                                 latitude = "",
                                 longitude = "",
                                 onLocationChange,
                                 disabled = false,
                             }) {
    const isSelector = mode === "select";

    const selectedPosition = getPosition(
        latitude,
        longitude
    );

    const groups = groupSightings(sightings);

    const positionsKey = JSON.stringify(
        groups.map((group) => group.position)
    );

    const visibleCount = groups.reduce(
        (total, group) =>
            total + group.records.length,
        0
    );

    const initialCenter = isSelector
        ? selectedPosition || DEFAULT_CENTER
        : groups[0]?.position || DEFAULT_CENTER;

    return (
        <section
            className={
                `sg-location-map-section ${mode}`
            }
        >

            {/* Map heading */}
            <div className="sg-map-header">

                <div className="sg-map-title">
                    <MapPin size={19} />

                    <h3>
                        {isSelector
                            ? "Select Observation Location"
                            : "Sighting Locations"}
                    </h3>
                </div>

                {isSelector ? (
                    <span
                        className={
                            `sg-map-location-badge ${
                                selectedPosition
                                    ? "selected"
                                    : "pending"
                            }`
                        }
                    >
            {selectedPosition
                ? "Location selected"
                : "No location selected"}
          </span>
                ) : (
                    <span className="sg-map-count">
            {visibleCount} sightings ·{" "}
                        {groups.length} locations
          </span>
                )}

            </div>

            {isSelector && (
                <p className="sg-map-instruction">
                    <MousePointer2 size={15} />

                    Click on the map to select
                    the observation location.
                </p>
            )}

            {/* Leaflet map */}
            <div className="sg-map-wrapper">

                <MapContainer
                    center={initialCenter}
                    zoom={DEFAULT_ZOOM}
                    scrollWheelZoom={false}
                    doubleClickZoom={false}
                    className="sg-leaflet-map"
                >

                    <TileLayer
                        attribution={
                            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        }
                        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    <MapResizeHandler />

                    <MapViewport
                        mode={mode}
                        latitude={
                            isSelector ? latitude : ""
                        }
                        longitude={
                            isSelector ? longitude : ""
                        }
                        positionsKey={positionsKey}
                    />

                    {/* Coordinate selection mode */}
                    {isSelector && (
                        <>
                            <MapClickHandler
                                onLocationChange={
                                    onLocationChange
                                }
                                disabled={disabled}
                            />

                            {selectedPosition && (
                                <CircleMarker
                                    center={selectedPosition}
                                    radius={9}
                                    interactive={false}
                                    pathOptions={{
                                        color: "#ffffff",
                                        fillColor: "#238457",
                                        fillOpacity: 1,
                                        weight: 3,
                                    }}
                                />
                            )}
                        </>
                    )}

                    {/* Saved sightings overview */}
                    {!isSelector &&
                        groups.map((group) => {
                            const firstRecord =
                                group.records[0];

                            const multiple =
                                group.records.length > 1;

                            const color = multiple
                                ? GROUP_COLOR
                                : STATUS_COLORS[
                                firstRecord.status
                                ] || "#64748b";

                            return (
                                <CircleMarker
                                    key={group.key}
                                    center={group.position}
                                    radius={multiple ? 12 : 8}
                                    pathOptions={{
                                        color: "#ffffff",
                                        fillColor: color,
                                        fillOpacity: 0.95,
                                        weight: 3,
                                    }}
                                >
                                    <Popup>

                                        <div className="sg-map-popup">

                                            <h4>
                                                {group.records.length}{" "}
                                                {multiple
                                                    ? "Sightings"
                                                    : "Sighting"}
                                            </h4>

                                            <small>
                                                {group.position[0].toFixed(6)}
                                                {", "}
                                                {group.position[1].toFixed(6)}
                                            </small>

                                            {group.records.map(
                                                (sighting) => (
                                                    <div
                                                        className="sg-map-popup-record"
                                                        key={sighting.id}
                                                    >
                                                        <strong>
                                                            {sighting.elephant_name ||
                                                                "Unidentified Elephant"}
                                                        </strong>

                                                        <span>
                              Sighting #{sighting.id}
                            </span>

                                                        <span
                                                            style={{
                                                                color:
                                                                    STATUS_COLORS[
                                                                        sighting.status
                                                                        ] || "#64748b",
                                                            }}
                                                        >
                              {sighting.status}
                            </span>
                                                    </div>
                                                )
                                            )}

                                        </div>

                                    </Popup>
                                </CircleMarker>
                            );
                        })}

                </MapContainer>

            </div>

            {/* Selected coordinates */}
            {isSelector && selectedPosition && (
                <div className="sg-map-coordinates">

                    <div>
                        <span>Latitude</span>

                        <strong>
                            {selectedPosition[0].toFixed(6)}
                        </strong>
                    </div>

                    <div>
                        <span>Longitude</span>

                        <strong>
                            {selectedPosition[1].toFixed(6)}
                        </strong>
                    </div>

                </div>
            )}

            {/* Overview map legend */}
            {!isSelector && (
                <div className="sg-map-legend">

                    {Object.entries(
                        STATUS_COLORS
                    ).map(([status, color]) => (
                        <div key={status}>

              <span
                  className="sg-map-legend-dot"
                  style={{
                      backgroundColor: color,
                  }}
              />

                            {status}

                        </div>
                    ))}

                    <div>
            <span
                className="sg-map-legend-dot"
                style={{
                    backgroundColor: GROUP_COLOR,
                }}
            />

                        Multiple sightings
                    </div>

                </div>
            )}

            <p className="sg-map-note">
                <Info size={15} />

                Recorded observation locations.
                Not live GPS positions.
            </p>

        </section>
    );
}

export default SightingLocationMap;