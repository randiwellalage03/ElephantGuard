import {
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";

import {
  AlertTriangle,
  RefreshCw,
  Clock,
} from "lucide-react";

import "./EarlyWarningAlerts.css";

const API_URL = "http://localhost:5000/api/early-warnings";
const REFRESH_INTERVAL = 30000;

function EarlyWarningAlerts() {
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const requestRef = useRef(null);

  // Fetch early warning data
  const fetchWarnings = useCallback(async (silent = false) => {
    // Prevent overlapping requests
    if (requestRef.current) {
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(API_URL, {
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to fetch early warnings");
      }

      const data = await response.json();

      if (!Array.isArray(data.warnings)) {
        throw new Error("Invalid warning response");
      }

      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setWarnings(data.warnings);
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        requestRef.current === controller
      ) {
        setError(err.message);
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Initial fetch and automatic refresh
  useEffect(() => {
    fetchWarnings();

    const intervalId = setInterval(() => {
      fetchWarnings(true);
    }, REFRESH_INTERVAL);

    // Cleanup when component unmounts
    return () => {
      clearInterval(intervalId);

      const controller = requestRef.current;
      requestRef.current = null;

      controller?.abort();
    };
  }, [fetchWarnings]);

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
          type="button"
          className="early-warning-refresh"
          onClick={() => fetchWarnings(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={16}
            className={
              loading || refreshing
                ? "early-warning-spinning"
                : ""
            }
          />

          {loading
            ? "Loading..."
            : refreshing
            ? "Refreshing..."
            : "Refresh"}
        </button>
      </div>

      <p className="early-warning-description">
        Simulated warnings based on stored GPS locations.
        Not live safety alerts.
      </p>

      {/* Automatic refresh indicator */}
      <div className="early-warning-auto-refresh">
        <span className="early-warning-live-dot"></span>

        <span>
          Auto-refresh enabled · Every 30s
        </span>

        {refreshing && (
          <span className="early-warning-updating">
            Updating...
          </span>
        )}
      </div>

      {/* Warning cards */}
      {loading ? (
        <p>Loading early warnings...</p>
      ) : error && !lastUpdated ? (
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

      {/* Background refresh error */}
      {error && lastUpdated && (
        <p
          className="early-warning-stale"
          role="alert"
        >
          Refresh failed. Showing previously fetched
          warning results. Data may be outdated.
        </p>
      )}

      {/* Last successful refresh time */}
      <div className="early-warning-last-updated">
        <Clock size={14} />

        <span>
          Last updated:{" "}
          {lastUpdated
            ? lastUpdated.toLocaleTimeString()
            : "Not updated yet"}
        </span>
      </div>
    </section>
  );
}

export default EarlyWarningAlerts;