import {
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";

import {
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Clock,
} from "lucide-react";

import "./EarlyWarningAlerts.css";
import { apiFetch } from "../services/apiClient";
import {
  useRefreshPreferences,
} from "../context/RefreshPreferencesContext";

const API_URL = "http://localhost:5000/api/early-warnings";

function EarlyWarningAlerts() {
  const { dashboardRefreshSeconds } =
      useRefreshPreferences();

  const REFRESH_INTERVAL =
      dashboardRefreshSeconds * 1000;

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
      const response = await apiFetch(API_URL, {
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
          !controller.signal.aborted &&
          requestRef.current === controller
      ) {
        console.error("Early Warning Alerts fetch error:", err);

        if (err instanceof TypeError) {
          setError(
              "Unable to connect to the server. Please try again shortly."
          );
        } else {
          setError(
              "Early warning data is temporarily unavailable. Please try again shortly."
          );
        }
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
  }, [fetchWarnings, REFRESH_INTERVAL]);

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
              Auto-refresh enabled · Every {dashboardRefreshSeconds}s
          </span>

          {refreshing && (
              <span className="early-warning-updating">
            Updating...
          </span>
          )}
        </div>

        {/* User-friendly error notification */}
        {error && (
            <div className="early-warning-error" role="alert">
              <AlertCircle
                  size={22}
                  className="early-warning-error-icon"
                  aria-hidden="true"
              />

              <div className="early-warning-error-content">
                <h3 className="early-warning-error-title">
                  {lastUpdated
                      ? "Unable to refresh early warnings"
                      : "Unable to load early warnings"}
                </h3>

                <p className="early-warning-error-message">
                  {error}
                </p>

                <p className="early-warning-error-note">
                  {lastUpdated
                      ? "Showing last successfully retrieved demo warnings. Data may be outdated."
                      : "No early warning data available yet."}
                </p>

                <div className="early-warning-error-retry">
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Automatic retry is enabled.</span>
                </div>
              </div>
            </div>
        )}

        {/* Initial loading state */}
        {loading && !lastUpdated && (
            <p className="early-warning-loading">
              Loading early warnings...
            </p>
        )}

        {/* Empty result after a successful fetch */}
        {lastUpdated && warnings.length === 0 && (
            <p className="early-warning-empty">
              {error
                  ? "No zone overlaps were detected in the last successful update."
                  : "No zone overlaps detected in the stored demo data."}
            </p>
        )}

        {/* Preserve previous warnings during refresh failures */}
        {lastUpdated && warnings.length > 0 && (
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