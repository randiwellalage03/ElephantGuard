import { useEffect, useState } from "react";
import {
    Bell,
    RefreshCw,
    AlertTriangle,
    SearchX,
    BellOff,
    RotateCcw,
} from "lucide-react";
import "./Alerts.css";
import { apiFetch } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:5000/api/alerts";

    function Alerts() {
    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [severityFilter, setSeverityFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [sourceFilter, setSourceFilter] = useState("All");
    const { isAdmin } = useAuth();
    const fetchAlerts = async () => {
        setLoading(true);
        setError("");

        try {
        const response = await apiFetch(API_URL);

        if (!response.ok) {
            throw new Error("Failed to fetch alerts");
        }

        const data = await response.json();

        if (!Array.isArray(data.alerts)) {
            throw new Error("Invalid alerts response");
        }

        setAlerts(data.alerts);
        } catch (err) {
        setError(err.message);
        } finally {
        setLoading(false);
        }
    };

    const [updatingId, setUpdatingId] = useState(null);

    const handleStatusChange = async (alertId, newStatus) => {
    setUpdatingId(alertId);
    setError("");

    try {
        const response = await apiFetch(
            `${API_URL}/${alertId}/status`,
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

        if (!response.ok) {
        throw new Error(
            data.error || "Failed to update alert status"
        );
        }

        // Update alert status in the UI
        setAlerts((previousAlerts) =>
        previousAlerts.map((alert) =>
            alert.id === alertId
            ? { ...alert, status: data.alert.status }
            : alert
        )
        );
    } catch (err) {
        setError(err.message);
    } finally {
        setUpdatingId(null);
    }
    };

    useEffect(() => {
        fetchAlerts();
    }, []);
    
    const filteredAlerts = alerts.filter((alert) => {
    const search = searchTerm.trim().toLowerCase();

    const matchesSearch =
        String(alert.id).includes(search) ||
        (alert.elephant_name || "")
        .toLowerCase()
        .includes(search) ||
        (alert.zone_name || "")
        .toLowerCase()
        .includes(search) ||
        (alert.message || "")
        .toLowerCase()
        .includes(search);

    const matchesSeverity =
        severityFilter === "All" ||
        alert.severity?.toLowerCase() ===
        severityFilter.toLowerCase();

    const matchesStatus =
        statusFilter === "All" ||
        alert.status?.toLowerCase() ===
        statusFilter.toLowerCase();

    const matchesSource =
        sourceFilter === "All" ||
        alert.alert_source?.toLowerCase() ===
        sourceFilter.toLowerCase();

    return (
        matchesSearch &&
        matchesSeverity &&
        matchesStatus &&
        matchesSource
    );
    });

    const clearFilters = () => {
    setSearchTerm("");
    setSeverityFilter("All");
    setStatusFilter("All");
    setSourceFilter("All");
    };


    return (
        <div className="alerts-page">
        <div className="alerts-header">
            <div>
            <h1>Alerts Management</h1>
            <p>View saved elephant monitoring alerts</p>
            </div>

            <button
            className="alerts-refresh-btn"
            onClick={fetchAlerts}
            disabled={loading}
            >
            <RefreshCw size={17} />
            {loading ? "Loading..." : "Refresh"}
            </button>
        </div>

        <div className="alerts-summary">
            <div className="alerts-summary-card">
            <Bell size={22} />
            <div>
                <span>Total Alerts</span>
                <strong>{alerts.length}</strong>
            </div>
            </div>

            <div className="alerts-summary-card">
            <AlertTriangle size={22} />
            <div>
                <span>High Risk</span>
                <strong>
                {alerts.filter(
                    (a) => a.severity?.toLowerCase() === "high"
                ).length}
                </strong>
            </div>
            </div>

            <div className="alerts-summary-card">
            <Bell size={22} />
            <div>
                <span>Active Alerts</span>
                <strong>
                {alerts.filter(
                    (a) => a.status?.toLowerCase() === "active"
                ).length}
                </strong>
            </div>
            </div>
        </div>

        <div className="alerts-list-section">
            <div className="alerts-list-header">
            <h2>Alert History</h2>

            <button
                type="button"
                className="alerts-clear-btn"
                onClick={clearFilters}
            >
                Clear Filters
            </button>
            </div>

            <div className="alerts-filter-bar">
            <input
                type="text"
                placeholder="Search alerts, elephants, zones..."
                aria-label="Search alerts"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
            />

            <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                aria-label="Filter by severity"
            >
                <option value="All">All Severities</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
            </select>

            <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
            >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Resolved">Resolved</option>
            </select>

            <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filter by source"
            >
                <option value="All">All Sources</option>
                <option value="Manual">Manual</option>
                <option value="GPS_AUTO">GPS Auto</option>
            </select>
            </div>

            <p className="alerts-result-count">
            Showing {filteredAlerts.length} of {alerts.length} alerts
            </p>

            {loading ? (
            <p>Loading alerts...</p>
            ) : error ? (
            <p className="alerts-error" role="alert">
                {error}
            </p>
            ) : filteredAlerts.length === 0 ? (
                <div className="alerts-empty-state" role="status">
                    <div className="alerts-empty-icon">
                        {alerts.length === 0 ? (
                            <BellOff size={36} strokeWidth={1.6} />
                        ) : (
                            <SearchX size={36} strokeWidth={1.6} />
                        )}
                    </div>

                    <h3>
                        {alerts.length === 0
                            ? "No alerts yet"
                            : "No matching alerts found"}
                    </h3>

                    <p>
                        {alerts.length === 0
                            ? "Generated elephant monitoring alerts will appear here when available."
                            : "We couldn't find any alerts matching your current search or filters. Try adjusting your criteria to see more results."}
                    </p>

                    {alerts.length > 0 && (
                        <button
                            type="button"
                            className="alerts-empty-reset-btn"
                            onClick={clearFilters}
                        >
                            <RotateCcw size={16} />
                            Reset Filters
                        </button>
                    )}
                </div>
            ) : (
            <div className="alerts-list">
                {filteredAlerts.map((alert) => (
                <div
                    key={alert.id}
                    className={`alerts-item ${
                    alert.severity?.toLowerCase() === "high"
                        ? "alerts-high"
                        : alert.severity?.toLowerCase() === "medium"
                        ? "alerts-medium"
                        : "alerts-low"
                    }`}
                >
                    <div className="alerts-item-top">
                    <strong>
                        {alert.elephant_name || "Unknown Elephant"}
                    </strong>

                    <span className="alerts-severity">
                        {alert.severity}
                    </span>
                    </div>

                    <p>{alert.message}</p>

                    <div className="alerts-item-meta">
                    <span>
                        Zone: {alert.zone_name || "N/A"}
                    </span>

                    <span>Status: {alert.status}</span>

                    <span>
                        Source: {alert.alert_source}
                    </span>

                    <span>
                        Created:{" "}
                        {alert.created_at
                        ? new Date(
                            alert.created_at
                            ).toLocaleString()
                        : "Unknown"}
                    </span>
                    </div>

                <div className="alerts-item-actions">
                <span
                    className={`alerts-status-badge ${
                    alert.status === "Resolved"
                        ? "resolved"
                        : "active"
                    }`}
                >
                    {alert.status}
                </span>

                {isAdmin && (
                    <button
                        type="button"
                        className={`alerts-status-btn ${
                        alert.status === "Resolved"
                            ? "reopen"
                            : "resolve"
                        }`}
                        onClick={() =>
                        handleStatusChange(
                            alert.id,
                            alert.status === "Resolved"
                            ? "Active"
                            : "Resolved"
                        )
                        }
                        disabled={updatingId !== null}
                    >
                        {updatingId === alert.id
                        ? "Updating..."
                        : alert.status === "Resolved"
                        ? "Reopen"
                        : "Resolve"}
                    </button>
                )}
                </div>

                </div>
                ))}
            </div>
            )}
        </div>

        <p className="alerts-demo-note">
            Demo monitoring data only. These are not live
            emergency warnings.
        </p>
        </div>
    );
    }

export default Alerts;
