import { useEffect, useState } from "react";

import {
    Binoculars,
    Clock,
    CheckCircle,
    CircleX,
    RefreshCw,
    AlertCircle,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import "./SightingsOverview.css";
import {
    useRefreshPreferences,
} from "../context/RefreshPreferencesContext";

const API_URL =
    "http://localhost:5000/api/sightings/summary";

function SightingsOverview() {
    const { dashboardRefreshSeconds } =
        useRefreshPreferences();

    const REFRESH_INTERVAL =
        dashboardRefreshSeconds * 1000;

    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        let isFetching = false;

        const fetchSummary = async () => {
            if (
                isFetching ||
                controller.signal.aborted
            ) {
                return;
            }

            isFetching = true;
            setLoading(true);
            setError("");

            try {
                const response = await apiFetch(
                    API_URL,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.error ||
                        data.message ||
                        "Failed to load sightings summary"
                    );
                }

                const values = [
                    data.total_sightings,
                    data.pending_sightings,
                    data.verified_sightings,
                    data.dismissed_sightings,
                ];

                if (
                    !values.every(
                        (value) =>
                            Number.isInteger(value) &&
                            value >= 0
                    ) ||
                    data.pending_sightings +
                    data.verified_sightings +
                    data.dismissed_sightings !==
                    data.total_sightings
                ) {
                    throw new Error(
                        "Invalid sightings summary response"
                    );
                }

                if (!controller.signal.aborted) {
                    setSummary(data);
                    setLastUpdated(new Date());
                }

            } catch {
                if (!controller.signal.aborted) {
                    setError(
                        "Sighting statistics are temporarily unavailable."
                    );
                }

            } finally {
                isFetching = false;

                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        // Initial API request
        fetchSummary();

        // Automatic refresh
        const intervalId = setInterval(
            fetchSummary,
            REFRESH_INTERVAL
        );

        // Cleanup on page navigation
        return () => {
            controller.abort();
            clearInterval(intervalId);
        };

    }, [refreshKey]);

    const refreshSummary = () => {
        setRefreshKey((previous) => previous + 1);
    };

    const statistics = [
        {
            title: "Pending Review",
            value: summary?.pending_sightings,
            icon: Clock,
            type: "pending",
        },
        {
            title: "Verified",
            value: summary?.verified_sightings,
            icon: CheckCircle,
            type: "verified",
        },
        {
            title: "Dismissed",
            value: summary?.dismissed_sightings,
            icon: CircleX,
            type: "dismissed",
        },
    ];

    return (
        <section className="sgo-section">

            <div className="sgo-header">

                <div>
                    <h2>
                        <Binoculars size={22} />
                        Sightings Overview
                    </h2>

                    <p>
                        Review status of recorded field observations.
                    </p>
                </div>

                <button
                    className="sgo-refresh-btn"
                    onClick={refreshSummary}
                    disabled={loading}
                >
                    <RefreshCw
                        size={16}
                        className={
                            loading ? "sgo-spinning" : ""
                        }
                    />

                    {loading ? "Refreshing..." : "Refresh"}
                </button>

            </div>

            <p className="sgo-auto-refresh">
                <span className="sgo-refresh-dot" />
                    Auto-refresh enabled · Every {dashboardRefreshSeconds}s
            </p>

            {error && (
                <div className="sgo-error" role="alert">

                    <AlertCircle size={21} />

                    <div>
                        <strong>
                            Unable to load sighting statistics
                        </strong>

                        <p>{error}</p>

                        <p>
                            {summary
                                ? "Showing previously loaded statistics."
                                : "No sighting statistics available yet."}
                        </p>

                        <small>
                            Automatic retry is enabled.
                        </small>
                    </div>

                </div>
            )}

            {loading && !summary && !error && (
                <div
                    className="sgo-loading"
                    role="status"
                >
                    Loading sighting statistics...
                </div>
            )}

            {summary && (
                <div className="sgo-stats-grid">

                    {statistics.map((stat) => {
                        const Icon = stat.icon;

                        return (
                            <div
                                className="sgo-stat-card"
                                key={stat.title}
                            >

                                <div
                                    className={
                                        `sgo-stat-icon ${stat.type}`
                                    }
                                >
                                    <Icon size={23} />
                                </div>

                                <div>
                                    <p>{stat.title}</p>
                                    <h3>{stat.value}</h3>
                                </div>

                            </div>
                        );
                    })}

                </div>
            )}

            <div className="sgo-footer">
                <Clock size={14} />

                <span>
                    Last updated: {lastUpdated
                        ? lastUpdated.toLocaleTimeString("en-US", {
                            timeZone: "Asia/Colombo",
                            hour: "numeric",
                            minute: "2-digit",
                            second: "2-digit",
                            hour12: true,
                        })
                        : "Not updated yet"}
                </span>
            </div>

        </section>
    );
}

export default SightingsOverview;