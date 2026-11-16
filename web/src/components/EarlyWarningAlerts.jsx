import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import "./EarlyWarningAlerts.css";

function EarlyWarningAlerts() {
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchWarnings = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/early-warnings"
      );

      if (!response.ok) {
        throw new Error("Failed to fetch early warnings");
      }

      const data = await response.json();

      if (!Array.isArray(data.warnings)) {
        throw new Error("Invalid warning response");
      }

      setWarnings(data.warnings);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWarnings();
  }, []);

  const getRiskClass = (level) => {
    switch (level?.toLowerCase()) {
      case "high":
        return "high";
      case "medium":
        return "medium";
      default:
        return "low";
    }
  };

  return (
    <section className="early-warning-section">
      <div className="early-warning-header">
        <div className="early-warning-title">
          <AlertTriangle size={22} />
          <h2>Early Warning Alerts</h2>
          <span className="early-warning-demo-badge">
            DEMO
          </span>
        </div>

        <button
          className="early-warning-refresh"
          onClick={fetchWarnings}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      <p className="early-warning-description">
        Simulated warnings based on stored GPS locations.
        Not live safety alerts.
      </p>

      {loading ? (
        <p>Loading early warnings...</p>
      ) : error ? (
        <p className="early-warning-error" role="alert">
          {error}
        </p>
      ) : warnings.length === 0 ? (
        <p className="early-warning-empty">
          No zone overlaps detected in the stored demo data.
        </p>
      ) : (
        <div className="early-warning-list">
          {warnings.map((warning) => (
            <div
              key={`${warning.elephant_id}-${warning.zone_id}`}
              className={`early-warning-card ${getRiskClass(
                warning.risk_level
              )}`}
            >
              <div className="early-warning-card-top">
                <strong>{warning.elephant_name}</strong>

                <span
                  className={`early-warning-risk ${getRiskClass(
                    warning.risk_level
                  )}`}
                >
                  {warning.risk_level} Risk
                </span>
              </div>

              <p>
                Inside <strong>{warning.zone_name}</strong>
              </p>

              <div className="early-warning-details">
                <span>
                  Distance: {warning.distance_meters} m
                </span>

                <span>
                  Zone Radius: {warning.radius_meters} m
                </span>
              </div>

              <small>
                GPS Recorded:{" "}
                {warning.recorded_at
                  ? new Date(
                      warning.recorded_at
                    ).toLocaleString()
                  : "Unknown"}
              </small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default EarlyWarningAlerts;
