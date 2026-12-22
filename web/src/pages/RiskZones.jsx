import { useEffect, useState } from "react";
import {
    MapPin,
    RefreshCw,
    CheckCircle,
    CirclePause,
    AlertTriangle,
    Search,
    SearchX,
    RotateCcw,
    Ruler,
    Clock,
    Navigation,
    Plus,
    Pencil,
    Power,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";
import RiskZoneForm from "../components/RiskZoneForm";
import "./RiskZones.css";

const API_URL =
    "http://localhost:5000/api/risk-zones";

const RISK_ZONE_WRITES_ENABLED = true;

function RiskZones() {
    const [zones, setZones] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const { isAdmin } = useAuth();
    const [statusUpdatingId, setStatusUpdatingId] = useState(null);
    const [statusError, setStatusError] = useState("");

    const [formState, setFormState] = useState(null);
    const [successMessage, setSuccessMessage] = useState("");

    // Search and filter states
    const [searchTerm, setSearchTerm] = useState("");
    const [riskFilter, setRiskFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");

    // Fetch risk zones from the authenticated API
    useEffect(() => {
        const controller = new AbortController();

        const fetchRiskZones = async () => {
            setLoading(true);
            setError("");

            try {
                const response = await apiFetch(API_URL, {
                    signal: controller.signal,
                    cache: "no-store",
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error ||
                        data.message ||
                        "Failed to load risk zones"
                    );
                }

                if (!Array.isArray(data)) {
                    throw new Error("Invalid risk zone response");
                }

                if (controller.signal.aborted) return;

                setZones(data);
                setHasLoaded(true);
                setLastUpdated(new Date());

            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchRiskZones();

        return () => controller.abort();
    }, [refreshKey]);

    // Manual refresh
    const refreshZones = () => {
        setRefreshKey((previous) => previous + 1);
    };

    const openAddForm = () => {
        setSuccessMessage("");

        setFormState({
            mode: "add",
            zone: null,
        });
    };

    const openEditForm = (zone) => {
        setSuccessMessage("");

        setFormState({
            mode: "edit",
            zone,
        });
    };

    const closeForm = () => {
        setFormState(null);
    };

    const handleZoneSaved = (zone, message) => {
        setFormState(null);

        setSuccessMessage(
            message || "Risk zone saved successfully."
        );

        refreshZones();
    };

    const handleZoneStatusChange = async (zone) => {
        if (
            !isAdmin ||
            !RISK_ZONE_WRITES_ENABLED ||
            statusUpdatingId !== null ||
            loading
        ) {
            return;
        }

        const newStatus = !zone.is_active;

        const action = newStatus
            ? "activate"
            : "deactivate";

        const confirmationMessage = newStatus
            ? `Activate "${zone.name}"? This zone will be included in GPS monitoring.`
            : `Deactivate "${zone.name}"? Monitoring for this zone will stop, but historical alerts will be preserved.`;

        const confirmed = window.confirm(
            confirmationMessage
        );

        if (!confirmed) return;

        setStatusUpdatingId(zone.id);
        setStatusError("");
        setSuccessMessage("");

        try {
            const response = await apiFetch(
                `${API_URL}/${zone.id}/status`,
                {
                    method: "PATCH",

                    headers: {
                        "Content-Type": "application/json",
                    },

                    body: JSON.stringify({
                        is_active: newStatus,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    data.message ||
                    `Failed to ${action} risk zone.`
                );
            }

            // Update the displayed record
            setZones((previousZones) =>
                previousZones.map((item) =>
                    item.id === zone.id
                        ? data.zone
                        : item
                )
            );

            setSuccessMessage(
                data.message ||
                `Risk zone ${
                    newStatus ? "activated" : "deactivated"
                } successfully.`
            );

            // Retrieve latest database records
            refreshZones();

        } catch (err) {
            setStatusError(err.message);

        } finally {
            setStatusUpdatingId(null);
        }
    };

    // Reset search and filters
    const resetFilters = () => {
        setSearchTerm("");
        setRiskFilter("All");
        setStatusFilter("All");
    };

    // Summary statistics
    const totalZones = zones.length;

    const activeZones = zones.filter(
        (zone) => zone.is_active === true
    ).length;

    const inactiveZones = zones.filter(
        (zone) => zone.is_active === false
    ).length;

    const activeHighRisk = zones.filter(
        (zone) =>
            zone.is_active === true &&
            zone.risk_level === "High"
    ).length;

    const statistics = [
        {
            title: "Total Zones",
            value: totalZones,
            icon: MapPin,
            type: "total",
        },
        {
            title: "Active Zones",
            value: activeZones,
            icon: CheckCircle,
            type: "active",
        },
        {
            title: "Inactive Zones",
            value: inactiveZones,
            icon: CirclePause,
            type: "inactive",
        },
        {
            title: "Active High Risk",
            value: activeHighRisk,
            icon: AlertTriangle,
            type: "high",
        },
    ];

    // Apply search and filters
    const filteredZones = zones.filter((zone) => {
        const search = searchTerm.trim().toLowerCase();

        const matchesSearch =
            zone.name.toLowerCase().includes(search) ||
            String(zone.id).includes(search);

        const matchesRisk =
            riskFilter === "All" ||
            zone.risk_level === riskFilter;

        const matchesStatus =
            statusFilter === "All" ||
            (
                statusFilter === "Active" &&
                zone.is_active === true
            ) ||
            (
                statusFilter === "Inactive" &&
                zone.is_active === false
            );

        return (
            matchesSearch &&
            matchesRisk &&
            matchesStatus
        );
    });

    const formatDate = (value) => {
        if (!value) return "Unknown";

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? "Unknown"
            : date.toLocaleString();
    };

    return (
        <div className="risk-zones-page">

            {/* Page header */}
            <div className="risk-zones-header">
                <div>
                    <h1>
                        <MapPin size={28} />
                        Risk Zone Management
                    </h1>

                    <p>
                        Monitor and manage configured risk zones.
                    </p>
                </div>

                <div className="rz-header-actions">

                    {isAdmin && (
                        <button
                            className="rz-add-btn"
                            onClick={openAddForm}
                            disabled={statusUpdatingId !== null || loading}
                        >
                            <Plus size={18} />
                            Add Risk Zone
                        </button>
                    )}

                    <button
                        className="rz-refresh-btn"
                        onClick={refreshZones}
                        disabled={loading || statusUpdatingId !== null}
                    >
                        <RefreshCw
                            size={17}
                            className={loading ? "rz-spinning" : ""}
                        />

                        {loading ? "Loading..." : "Refresh"}
                    </button>

                </div>
            </div>

            {/* Last successful update */}
            <p className="rz-last-updated">
                <Clock size={14} />
                Last updated: {
                lastUpdated
                    ? formatDate(lastUpdated)
                    : "Not updated yet"
            }
            </p>

            {statusError && (
                <div className="rz-error" role="alert">
                    <AlertTriangle size={22} />

                    <div className="rz-error-content">
                        <strong>
                            Unable to update risk zone status
                        </strong>

                        <p>{statusError}</p>
                    </div>
                </div>
            )}

            {/* Error state */}
            {error && (
                <div className="rz-error" role="alert">
                    <AlertTriangle size={22} />

                    <div className="rz-error-content">
                        <strong>Unable to load risk zones</strong>

                        <p>{error}</p>

                        {hasLoaded && (
                            <p>Showing previously loaded data.</p>
                        )}

                        <button
                            className="rz-retry-btn"
                            onClick={refreshZones}
                            disabled={loading}
                        >
                            <RefreshCw size={15} />
                            Try again
                        </button>
                    </div>
                </div>
            )}

            {/* Initial loading */}
            {loading && !hasLoaded && (
                <div
                    className="rz-loading-state"
                    role="status"
                >
                    <RefreshCw
                        size={26}
                        className="rz-spinning"
                    />
                    <p>Loading risk zones...</p>
                </div>
            )}

            {hasLoaded && (
                <>
                    {/* Statistics cards */}
                    <div className="rz-stats-grid">
                        {statistics.map((stat) => {
                            const Icon = stat.icon;

                            return (
                                <div
                                    className="rz-stat-card"
                                    key={stat.title}
                                >
                                    <div
                                        className={
                                            `rz-stat-icon ${stat.type}`
                                        }
                                    >
                                        <Icon size={24} />
                                    </div>

                                    <div>
                                        <p>{stat.title}</p>
                                        <h2>{stat.value}</h2>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Risk zones list */}
                    <section className="rz-list-section">

                        <div className="rz-list-header">
                            <h2>Configured Risk Zones</h2>
                        </div>

                        {/* Search and filters */}
                        <div className="rz-filter-bar">

                            <div className="rz-search-field">
                                <Search size={18} />

                                <input
                                    type="search"
                                    aria-label="Search risk zones"
                                    placeholder="Search risk zones..."
                                    value={searchTerm}
                                    onChange={(event) =>
                                        setSearchTerm(event.target.value)
                                    }
                                />
                            </div>

                            <select
                                aria-label="Filter by risk level"
                                value={riskFilter}
                                onChange={(event) =>
                                    setRiskFilter(event.target.value)
                                }
                            >
                                <option value="All">
                                    All Risk Levels
                                </option>

                                <option value="High">High Risk</option>
                                <option value="Medium">Medium Risk</option>
                                <option value="Low">Low Risk</option>
                            </select>

                            <select
                                aria-label="Filter by status"
                                value={statusFilter}
                                onChange={(event) =>
                                    setStatusFilter(event.target.value)
                                }
                            >
                                <option value="All">All Statuses</option>
                                <option value="Active">Active</option>
                                <option value="Inactive">Inactive</option>
                            </select>

                            <button
                                className="rz-reset-btn"
                                onClick={resetFilters}
                            >
                                <RotateCcw size={16} />
                                Reset Filters
                            </button>

                        </div>

                        <p className="rz-result-count">
                            Showing {filteredZones.length} of{" "}
                            {zones.length} risk zones
                        </p>

                        {/* Empty state */}
                        {filteredZones.length === 0 ? (
                            <div className="rz-empty-state">

                                <div className="rz-empty-icon">
                                    <SearchX size={32} />
                                </div>

                                <h3>
                                    {zones.length === 0
                                        ? "No risk zones configured"
                                        : "No matching risk zones"}
                                </h3>

                                <p>
                                    {zones.length === 0
                                        ? "There are no configured risk zones yet."
                                        : "Try changing your search or filters."}
                                </p>

                                {zones.length > 0 && (
                                    <button
                                        className="rz-reset-btn"
                                        onClick={resetFilters}
                                    >
                                        <RotateCcw size={16} />
                                        Reset Filters
                                    </button>
                                )}

                            </div>
                        ) : (
                            <div className="rz-zone-grid">

                                {filteredZones.map((zone) => {
                                    const riskClass =
                                        zone.risk_level.toLowerCase();

                                    return (
                                        <article
                                            key={zone.id}
                                            className={
                                                `rz-zone-card ${riskClass}`
                                            }
                                        >
                                            <div className="rz-zone-card-header">

                                                <div className="rz-zone-title">
                                                    <div
                                                        className={
                                                            `rz-zone-icon ${riskClass}`
                                                        }
                                                    >
                                                        <MapPin size={23} />
                                                    </div>

                                                    <div>
                                                        <h3>{zone.name}</h3>
                                                        <span>
                                                          Zone ID: {zone.id}
                                                        </span>
                                                    </div>
                                                </div>

                                                <span
                                                    className={
                                                        `rz-risk-badge ${riskClass}`
                                                    }
                                                >
                                                  {zone.risk_level} Risk
                                                </span>

                                            </div>

                                            {/* Coordinates and radius */}
                                            <div className="rz-zone-details">

                                                <div className="rz-detail">
                                                  <span>
                                                    <Navigation size={14} />
                                                    Latitude
                                                  </span>
                                                    <strong>
                                                        {Number(
                                                            zone.latitude
                                                        ).toFixed(5)}
                                                    </strong>
                                                </div>

                                                <div className="rz-detail">
                                                  <span>
                                                    <Navigation size={14} />
                                                    Longitude
                                                  </span>
                                                    <strong>
                                                        {Number(
                                                            zone.longitude
                                                        ).toFixed(5)}
                                                    </strong>
                                                </div>

                                                <div className="rz-detail">
                                                  <span>
                                                    <Ruler size={14} />
                                                    Radius
                                                  </span>

                                                    <strong>
                                                        {Number(
                                                            zone.radius_meters
                                                        ).toLocaleString()} m
                                                    </strong>
                                                </div>

                                            </div>

                                            {/* Zone status */}
                                            <div className="rz-zone-footer">
                                                <span
                                                    className={
                                                        `rz-status-badge ${
                                                            zone.is_active
                                                                ? "active"
                                                                : "inactive"
                                                        }`
                                                    }
                                                >
                                                  {zone.is_active
                                                      ? <CheckCircle size={14} />
                                                      : <CirclePause size={14} />}

                                                    {zone.is_active
                                                        ? "Active"
                                                        : "Inactive"}
                                                </span>

                                                <small>
                                                    Updated:{" "}
                                                    {formatDate(zone.updated_at)}
                                                </small>

                                                {isAdmin && (
                                                    <div className="rz-zone-actions">

                                                        <button
                                                            className="rz-edit-btn"
                                                            onClick={() => openEditForm(zone)}
                                                            disabled={
                                                                loading ||
                                                                statusUpdatingId !== null
                                                            }
                                                            aria-label={`Edit ${zone.name}`}
                                                        >
                                                            <Pencil size={15} />
                                                            Edit
                                                        </button>

                                                        <button
                                                            className={
                                                                `rz-toggle-status-btn ${
                                                                    zone.is_active
                                                                        ? "deactivate"
                                                                        : "activate"
                                                                }`
                                                            }
                                                            onClick={() =>
                                                                handleZoneStatusChange(zone)
                                                            }
                                                            disabled={
                                                                !RISK_ZONE_WRITES_ENABLED ||
                                                                loading ||
                                                                statusUpdatingId !== null
                                                            }
                                                            aria-label={
                                                                `${zone.is_active
                                                                    ? "Deactivate"
                                                                    : "Activate"} ${zone.name}`
                                                            }
                                                        >
                                                            {statusUpdatingId === zone.id ? (
                                                                <RefreshCw
                                                                    size={15}
                                                                    className="rz-spinning"
                                                                />
                                                            ) : (
                                                                <Power size={15} />
                                                            )}

                                                            {statusUpdatingId === zone.id
                                                                ? "Updating..."
                                                                : zone.is_active
                                                                    ? "Deactivate"
                                                                    : "Activate"}
                                                        </button>

                                                    </div>
                                                )}

                                            </div>

                                        </article>
                                    );
                                })}

                            </div>
                        )}

                    </section>

                    <p className="rz-demo-note">
                        Risk zones are configured for simulated
                        GPS monitoring. These are not verified
                        live safety boundaries.
                    </p>

                </>
            )}

            {isAdmin && formState && (
                <RiskZoneForm
                    key={
                        formState.zone
                            ? `edit-${formState.zone.id}`
                            : "add-zone"
                    }
                    zone={formState.zone}
                    writesEnabled={RISK_ZONE_WRITES_ENABLED}
                    onClose={closeForm}
                    onSaved={handleZoneSaved}
                />
            )}

        </div>
    );
}

export default RiskZones;