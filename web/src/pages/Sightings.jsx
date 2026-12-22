import { useEffect, useState } from "react";

import {
    Binoculars,
    RefreshCw,
    Clock,
    CheckCircle,
    CircleX,
    Search,
    SearchX,
    RotateCcw,
    MapPin,
    CalendarDays,
    User,
    AlertTriangle,
    Plus,
    Pencil,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";
import SightingForm from "../components/SightingForm";
import SightingLocationMap from "../components/SightingLocationMap";
import "./Sightings.css";

const API_URL =
    "http://localhost:5000/api/sightings";

// Format timezone-aware timestamps
function formatDate(value) {
    if (!value) return "Not recorded";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Not recorded";
    }

    return date.toLocaleString("en-GB", {
        timeZone: "Asia/Colombo",
        dateStyle: "medium",
        timeStyle: "short",
    });
}

// Preserve existing database local timestamps
function formatReportedDate(value) {
    if (!value) return "Not recorded";

    return String(value)
        .replace("T", " ")
        .slice(0, 19);
}

function Sightings({ onDataChanged }) {
    const [sightings, setSightings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [reviewingId, setReviewingId] = useState(null);
    const [reviewError, setReviewError] = useState("");

    const { isAdmin } = useAuth();

    const [formState, setFormState] = useState(null);
    const [successMessage, setSuccessMessage] = useState("");

    // Filter states
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");

    const [identificationFilter, setIdentificationFilter] =
        useState("All");

    // Retrieve sightings from backend API
    useEffect(() => {
        const controller = new AbortController();

        const fetchSightings = async () => {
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
                        "Failed to load sightings"
                    );
                }

                if (!Array.isArray(data)) {
                    throw new Error("Invalid sightings response");
                }

                if (controller.signal.aborted) return;

                setSightings(data);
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

        fetchSightings();

        return () => controller.abort();

    }, [refreshKey]);

    // Manual refresh
    const refreshSightings = () => {
        setRefreshKey((previous) => previous + 1);
    };

    const openAddForm = () => {
        setSuccessMessage("");

        setFormState({
            mode: "add",
            sighting: null,
        });
    };

    const openEditForm = (sighting) => {
        setSuccessMessage("");

        setFormState({
            mode: "edit",
            sighting,
        });
    };

    const closeForm = () => {
        setFormState(null);
    };

    const handleSightingSaved = (sighting, message) => {
        setFormState(null);
        setReviewError("");

        setSuccessMessage(
            message || "Sighting saved successfully."
        );

        refreshSightings();
        onDataChanged?.();
    };

    const handleReviewStatus = async (
        sighting,
        newStatus
    ) => {
        if (
            !isAdmin ||
            loading ||
            reviewingId !== null
        ) {
            return;
        }

        const messages = {
            Verified: `Verify sighting #${sighting.id}?`,
            Dismissed: `Dismiss sighting #${sighting.id}? The record will be preserved.`,
            Pending: `Reopen sighting #${sighting.id} for review?`,
        };

        const confirmed = window.confirm(
            messages[newStatus]
        );

        if (!confirmed) return;

        setReviewingId(sighting.id);
        setReviewError("");
        setSuccessMessage("");

        try {
            const response = await apiFetch(
                `${API_URL}/${sighting.id}/status`,
                {
                    method: "PATCH",

                    headers: {
                        "Content-Type": "application/json",
                    },

                    body: JSON.stringify({
                        status: newStatus,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Failed to update sighting status"
                );
            }

            // Update the current sighting record
            setSightings((previousSightings) =>
                previousSightings.map((item) =>
                    item.id === sighting.id
                        ? data.sighting
                        : item
                )
            );

            setSuccessMessage(
                data.message ||
                "Sighting status updated successfully."
            );

            // Refresh latest database records
            refreshSightings();

            // Request dashboard statistics refresh
            onDataChanged?.();

        } catch (err) {
            setReviewError(err.message);

        } finally {
            setReviewingId(null);
        }
    };

    // Reset filters
    const resetFilters = () => {
        setSearchTerm("");
        setStatusFilter("All");
        setIdentificationFilter("All");
    };

    // Summary statistics
    const totalSightings = sightings.length;

    const pendingSightings = sightings.filter(
        (sighting) => sighting.status === "Pending"
    ).length;

    const verifiedSightings = sightings.filter(
        (sighting) => sighting.status === "Verified"
    ).length;

    const dismissedSightings = sightings.filter(
        (sighting) => sighting.status === "Dismissed"
    ).length;

    const statistics = [
        {
            title: "Total Sightings",
            value: totalSightings,
            icon: Binoculars,
            type: "total",
        },
        {
            title: "Pending Review",
            value: pendingSightings,
            icon: Clock,
            type: "pending",
        },
        {
            title: "Verified",
            value: verifiedSightings,
            icon: CheckCircle,
            type: "verified",
        },
        {
            title: "Dismissed",
            value: dismissedSightings,
            icon: CircleX,
            type: "dismissed",
        },
    ];

    // Search and filter logic
    const filteredSightings = sightings.filter(
        (sighting) => {
            const search =
                searchTerm.trim().toLowerCase();

            const elephantName =
                sighting.elephant_name ||
                "Unidentified Elephant";

            const searchableText = [
                sighting.id,
                elephantName,
                sighting.description,
                sighting.reporter_name,
            ]
                .filter((value) => value != null)
                .join(" ")
                .toLowerCase();

            const matchesSearch =
                searchableText.includes(search);

            const matchesStatus =
                statusFilter === "All" ||
                sighting.status === statusFilter;

            const matchesIdentification =
                identificationFilter === "All" ||
                (
                    identificationFilter === "Identified" &&
                    sighting.elephant_id != null
                ) ||
                (
                    identificationFilter === "Unidentified" &&
                    sighting.elephant_id == null
                );

            return (
                matchesSearch &&
                matchesStatus &&
                matchesIdentification
            );
        }
    );

    return (
        <div className="sightings-page">

            {/* Page header */}
            <div className="sightings-header">

                <div>
                    <h1>
                        <Binoculars size={28} />
                        Elephant Sightings
                    </h1>

                    <p>
                        Monitor recorded elephant observations.
                    </p>
                </div>

                <div className="sg-header-actions">

                    {isAdmin && (
                        <button
                            className="sg-add-btn"
                            onClick={openAddForm}
                            disabled={loading || reviewingId !== null}
                        >
                            <Plus size={18} />
                            New Sighting
                        </button>
                    )}

                    <button
                        className="sg-refresh-btn"
                        onClick={refreshSightings}
                        disabled={loading || reviewingId !== null}
                    >
                        <RefreshCw
                            size={17}
                            className={loading ? "sg-spinning" : ""}
                        />

                        {loading ? "Loading..." : "Refresh"}
                    </button>

                </div>

            </div>

            <p className="sg-last-updated">
                <Clock size={14} />

                Last updated: {
                lastUpdated
                    ? formatDate(lastUpdated)
                    : "Not updated yet"
            }
            </p>

            {/* Error notification */}
            {error && (
                <div className="sg-error" role="alert">

                    <AlertTriangle size={22} />

                    <div>
                        <strong>Unable to load sightings</strong>

                        <p>{error}</p>

                        {hasLoaded && (
                            <p>
                                Showing previously loaded sighting records.
                            </p>
                        )}

                        <button
                            className="sg-retry-btn"
                            onClick={refreshSightings}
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
                    className="sg-loading-state"
                    role="status"
                >
                    <RefreshCw
                        size={26}
                        className="sg-spinning"
                    />

                    <p>Loading sightings...</p>
                </div>
            )}

            {hasLoaded && (
                <>
                    {/* Summary statistics */}
                    <div className="sg-stats-grid">

                        {statistics.map((stat) => {
                            const Icon = stat.icon;

                            return (
                                <div
                                    className="sg-stat-card"
                                    key={stat.title}
                                >
                                    <div
                                        className={
                                            `sg-stat-icon ${stat.type}`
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

                    {/* Sightings records */}
                    <section className="sg-list-section">

                        <div className="sg-list-header">
                            <h2>Sighting Records</h2>
                        </div>

                        {/* Search and filters */}
                        <div className="sg-filter-bar">

                            <div className="sg-search-field">
                                <Search size={18} />

                                <input
                                    type="search"
                                    placeholder="Search sightings..."
                                    aria-label="Search sightings"
                                    value={searchTerm}
                                    onChange={(event) =>
                                        setSearchTerm(event.target.value)
                                    }
                                />
                            </div>

                            <select
                                aria-label="Filter by status"
                                value={statusFilter}
                                onChange={(event) =>
                                    setStatusFilter(event.target.value)
                                }
                            >
                                <option value="All">
                                    All Statuses
                                </option>

                                <option value="Pending">
                                    Pending
                                </option>

                                <option value="Verified">
                                    Verified
                                </option>

                                <option value="Dismissed">
                                    Dismissed
                                </option>
                            </select>

                            <select
                                aria-label="Filter by elephant identification"
                                value={identificationFilter}
                                onChange={(event) =>
                                    setIdentificationFilter(
                                        event.target.value
                                    )
                                }
                            >
                                <option value="All">
                                    All Elephants
                                </option>

                                <option value="Identified">
                                    Identified
                                </option>

                                <option value="Unidentified">
                                    Unidentified
                                </option>
                            </select>

                            <button
                                className="sg-reset-btn"
                                onClick={resetFilters}
                            >
                                <RotateCcw size={16} />
                                Reset Filters
                            </button>

                        </div>

                        <p className="sg-result-count">
                            Showing {filteredSightings.length} of{" "}
                            {sightings.length} sightings
                        </p>

                        {filteredSightings.length > 0 && (
                            <SightingLocationMap
                                mode="overview"
                                sightings={filteredSightings}
                            />
                        )}

                        {/* Empty state */}
                        {filteredSightings.length === 0 ? (
                            <div className="sg-empty-state">

                                <div className="sg-empty-icon">
                                    <SearchX size={32} />
                                </div>

                                <h3>
                                    {sightings.length === 0
                                        ? "No sightings recorded"
                                        : "No matching sightings"}
                                </h3>

                                <p>
                                    {sightings.length === 0
                                        ? "There are no saved observations yet."
                                        : "Try changing your search or filters."}
                                </p>

                                {sightings.length > 0 && (
                                    <button
                                        className="sg-reset-btn"
                                        onClick={resetFilters}
                                    >
                                        <RotateCcw size={16} />
                                        Reset Filters
                                    </button>
                                )}

                            </div>
                        ) : (
                            <div className="sg-record-grid">

                                {filteredSightings.map((sighting) => {
                                    const statusClass =
                                        sighting.status.toLowerCase();

                                    return (
                                        <article
                                            className={
                                                `sg-record-card ${statusClass}`
                                            }
                                            key={sighting.id}
                                        >

                                            {/* Sighting title */}
                                            <div className="sg-record-header">

                                                <div className="sg-record-title">

                                                    <div className="sg-record-icon">
                                                        <Binoculars size={23} />
                                                    </div>

                                                    <div>
                                                        <h3>
                                                            {sighting.elephant_name ||
                                                                "Unidentified Elephant"}
                                                        </h3>

                                                        <span>
                              Sighting #{sighting.id}
                            </span>
                                                    </div>

                                                </div>

                                                <span
                                                    className={
                                                        `sg-status-badge ${statusClass}`
                                                    }
                                                >
                          {sighting.status === "Pending"
                              ? <Clock size={13} />
                              : sighting.status === "Verified"
                                  ? <CheckCircle size={13} />
                                  : <CircleX size={13} />}

                                                    {sighting.status}
                        </span>

                                            </div>

                                            {/* Observation description */}
                                            <div className="sg-description">

                                                <strong>
                                                    Observation
                                                </strong>

                                                <p>
                                                    {sighting.description ||
                                                        "No observation description recorded."}
                                                </p>

                                            </div>

                                            {/* Location details */}
                                            <div className="sg-location-grid">

                                                <div>
                          <span>
                            <MapPin size={14} />
                            Latitude
                          </span>

                                                    <strong>
                                                        {Number(
                                                            sighting.latitude
                                                        ).toFixed(5)}
                                                    </strong>
                                                </div>

                                                <div>
                          <span>
                            <MapPin size={14} />
                            Longitude
                          </span>

                                                    <strong>
                                                        {Number(
                                                            sighting.longitude
                                                        ).toFixed(5)}
                                                    </strong>
                                                </div>

                                            </div>

                                            {/* Observation metadata */}
                                            <div className="sg-record-meta">

                                                <div>
                                                    <CalendarDays size={15} />

                                                    <span>
                            Observed:{" "}
                                                        <strong>
                              {formatDate(
                                  sighting.observed_at
                              )}
                            </strong>
                          </span>
                                                </div>

                                                <div>
                                                    <Clock size={15} />

                                                    <span>
                            Reported:{" "}
                                                        <strong>
                              {formatReportedDate(
                                  sighting.reported_at
                              )}
                            </strong>
                          </span>
                                                </div>

                                                <div>
                                                    <User size={15} />

                                                    <span>
                            Reporter:{" "}
                                                        <strong>
                              {sighting.reporter_name ||
                                  "Not recorded"}
                            </strong>
                          </span>
                                                </div>

                                            </div>

                                            {/* Review information */}
                                            {sighting.status !== "Pending" && (
                                                <div className="sg-review-info">

                                                    <strong>
                                                        Review Details
                                                    </strong>

                                                    <p>
                                                        Reviewed by:{" "}
                                                        {sighting.reviewer_name ||
                                                            "Not recorded"}
                                                    </p>

                                                    <p>
                                                        Reviewed at:{" "}
                                                        {formatDate(
                                                            sighting.reviewed_at
                                                        )}
                                                    </p>

                                                </div>
                                            )}

                                            <div className="sg-record-footer">

                                                <span
                                                    className={
                                                        `sg-identification-badge ${
                                                            sighting.elephant_id != null
                                                                ? "identified"
                                                                : "unidentified"
                                                        }`
                                                    }
                                                >
                                                  {sighting.elephant_id != null
                                                      ? "Identified"
                                                      : "Unidentified"}
                                                </span>

                                                <small>
                                                    Updated:{" "}
                                                    {formatDate(
                                                        sighting.updated_at
                                                    )}
                                                </small>

                                                {isAdmin && (
                                                    <div className="sg-record-actions">

                                                        {/* Edit sighting */}
                                                        <button
                                                            className="sg-edit-btn"
                                                            onClick={() => openEditForm(sighting)}
                                                            disabled={
                                                                loading ||
                                                                reviewingId !== null
                                                            }
                                                            aria-label={`Edit sighting ${sighting.id}`}
                                                        >
                                                            <Pencil size={15} />
                                                            Edit
                                                        </button>

                                                        {sighting.status === "Pending" ? (
                                                            <>
                                                                {/* Verify sighting */}
                                                                <button
                                                                    className="sg-review-btn verify"
                                                                    onClick={() =>
                                                                        handleReviewStatus(
                                                                            sighting,
                                                                            "Verified"
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        loading ||
                                                                        reviewingId !== null
                                                                    }
                                                                    aria-label={
                                                                        `Verify sighting ${sighting.id}`
                                                                    }
                                                                >
                                                                    <CheckCircle size={15} />
                                                                    Verify
                                                                </button>

                                                                {/* Dismiss sighting */}
                                                                <button
                                                                    className="sg-review-btn dismiss"
                                                                    onClick={() =>
                                                                        handleReviewStatus(
                                                                            sighting,
                                                                            "Dismissed"
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        loading ||
                                                                        reviewingId !== null
                                                                    }
                                                                    aria-label={
                                                                        `Dismiss sighting ${sighting.id}`
                                                                    }
                                                                >
                                                                    <CircleX size={15} />
                                                                    Dismiss
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <button
                                                                className="sg-review-btn reopen"
                                                                onClick={() =>
                                                                    handleReviewStatus(
                                                                        sighting,
                                                                        "Pending"
                                                                    )
                                                                }
                                                                disabled={
                                                                    loading ||
                                                                    reviewingId !== null
                                                                }
                                                                aria-label={
                                                                    `Reopen sighting ${sighting.id}`
                                                                }
                                                            >
                                                                <RotateCcw size={15} />
                                                                Reopen
                                                            </button>
                                                        )}

                                                        {reviewingId === sighting.id && (
                                                            <span
                                                                className="sg-review-loading"
                                                                role="status"
                                                            >
                                                                <RefreshCw
                                                                    size={14}
                                                                    className="sg-spinning"
                                                                />

                                                                Updating...
                                                            </span>
                                                        )}

                                                    </div>
                                                )}

                                            </div>

                                        </article>
                                    );
                                })}

                            </div>
                        )}

                    </section>

                    <p className="sg-demo-note">
                        Sightings are manually recorded observations,
                        separate from automatic GPS tracking.
                        Demo records are not verified live safety alerts.
                    </p>

                    {successMessage && (
                        <div
                            className="sg-success-message"
                            role="status"
                        >
                            <CheckCircle size={20} />
                            <span>{successMessage}</span>
                        </div>
                    )}

                    {reviewError && (
                        <div className="sg-error" role="alert">

                            <AlertTriangle size={22} />

                            <div>
                                <strong>
                                    Unable to update sighting status
                                </strong>

                                <p>{reviewError}</p>
                            </div>

                        </div>
                    )}

                </>
            )}

            {isAdmin && formState && (
                <SightingForm
                    key={
                        formState.sighting
                            ? `edit-${formState.sighting.id}`
                            : "new-sighting"
                    }
                    sighting={formState.sighting}
                    onClose={closeForm}
                    onSaved={handleSightingSaved}
                />
            )}

        </div>
    );
}

export default Sightings;