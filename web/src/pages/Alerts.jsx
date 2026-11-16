import { useEffect, useState } from "react";
import { Bell, RefreshCw, AlertTriangle } from "lucide-react";
import "./Alerts.css";

const API_URL = "http://localhost:5000/api/alerts";

function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");

  const fetchAlerts = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(API_URL);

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
        const response = await fetch(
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

  const filteredAlerts =
    filter === "All"
      ? alerts
      : alerts.filter(
          (alert) =>
            alert.severity?.toLowerCase() ===
            filter.toLowerCase()
        );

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

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter alerts by severity"
          >
            <option value="All">All Severities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {loading ? (
          <p>Loading alerts...</p>
        ) : error ? (
          <p className="alerts-error" role="alert">
            {error}
          </p>
        ) : filteredAlerts.length === 0 ? (
          <p>No alerts found.</p>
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
