import { useEffect, useState, useRef, useCallback } from "react";
import {
  Bell,
  BellRing,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import "./AlertsOverview.css";
import { apiFetch } from "../services/apiClient";
import {
  useRefreshPreferences,
} from "../context/RefreshPreferencesContext";

const API_URL = "http://localhost:5000/api/alerts/summary";

function AlertsOverview() {
  const { dashboardRefreshSeconds } =
      useRefreshPreferences();

  const REFRESH_INTERVAL =
      dashboardRefreshSeconds * 1000;

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const requestRef = useRef(null);

  const fetchSummary = useCallback(async (silent = false) => {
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
      });

      if (!response.ok) {
        throw new Error("Failed to load alerts summary");
      }

      const data = await response.json();

      if (!data.success || !data.summary) {
        throw new Error("Invalid summary response");
      }

      if (
          controller.signal.aborted ||
          requestRef.current !== controller
      ) {
        return;
      }

      setSummary(data.summary);
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      if (
          err.name !== "AbortError" &&
          !controller.signal.aborted &&
          requestRef.current === controller
      ) {
        console.error("Alerts Overview fetch error:", err);

        if (err instanceof TypeError) {
          setError(
              "Unable to connect to the server. Please try again shortly."
          );
        } else {
          setError(
              "Alert statistics are temporarily unavailable. Please try again shortly."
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

  useEffect(() => {
    fetchSummary();

    const intervalId = setInterval(() => {
      fetchSummary(true);
    }, REFRESH_INTERVAL);

    return () => {
      clearInterval(intervalId);

      const controller = requestRef.current;
      requestRef.current = null;
      controller?.abort();
    };
  }, [fetchSummary, REFRESH_INTERVAL]);

  const cards = [
    {
      title: "Total Alerts",
      value: summary?.total_alerts ?? 0,
      icon: Bell,
      type: "total",
    },
    {
      title: "Active Alerts",
      value: summary?.active_alerts ?? 0,
      icon: BellRing,
      type: "active",
    },
    {
      title: "Active High Risk",
      value: summary?.high_risk_alerts ?? 0,
      icon: AlertTriangle,
      type: "high",
    },
    {
      title: "Resolved Alerts",
      value: summary?.resolved_alerts ?? 0,
      icon: CheckCircle,
      type: "resolved",
    },
  ];

  return (
      <section className="alerts-overview">
        <div className="alerts-overview-header">
          <div>
            <h2>Alerts Overview</h2>
            <p>Monitor saved alert statistics</p>
          </div>

          <button
              type="button"
              className="overview-refresh-btn"
              onClick={() => fetchSummary(true)}
              disabled={loading || refreshing}
          >
            <RefreshCw
                size={16}
                className={
                  loading || refreshing ? "overview-spinning" : ""
                }
            />

            {loading
                ? "Loading..."
                : refreshing
                    ? "Refreshing..."
                    : "Refresh"}
          </button>
        </div>

        <div className="overview-auto-refresh">
          <span className="overview-live-dot"></span>

          <span>
              Auto-refresh enabled · Every {dashboardRefreshSeconds}s
          </span>

          {refreshing && (
              <span className="overview-refreshing-text">
            Updating...
          </span>
          )}
        </div>

        {/* User-friendly error notification */}
        {error && (
            <div className="overview-error" role="alert">
              <AlertCircle
                  size={22}
                  className="overview-error-icon"
                  aria-hidden="true"
              />

              <div className="overview-error-content">
                <h3 className="overview-error-title">
                  {summary
                      ? "Unable to refresh alert data"
                      : "Unable to load alert data"}
                </h3>

                <p className="overview-error-message">
                  {error}
                </p>

                <p className="overview-error-note">
                  {summary
                      ? "Showing last successfully retrieved data."
                      : "No alert statistics available yet."}
                </p>

                <div className="overview-error-retry">
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Automatic retry is enabled.</span>
                </div>
              </div>
            </div>
        )}

        {/* Initial loading state */}
        {loading && !summary && (
            <p className="overview-loading">
              Loading alerts summary...
            </p>
        )}

        {/* Statistics remain visible during refresh failures */}
        {summary && (
            <div className="alerts-overview-grid">
              {cards.map((card) => {
                const Icon = card.icon;

                return (
                    <div
                        key={card.title}
                        className={`overview-card ${card.type}`}
                    >
                      <div className="overview-icon">
                        <Icon size={24} />
                      </div>

                      <div className="overview-card-info">
                        <p>{card.title}</p>
                        <h3>{card.value}</h3>
                      </div>
                    </div>
                );
              })}
            </div>
        )}

        <div className="overview-last-updated">
          Last updated:{" "}
          {lastUpdated
              ? lastUpdated.toLocaleTimeString()
              : "Not updated yet"}
        </div>

        <p className="overview-demo-note">
          Statistics based on saved demo monitoring alerts.
        </p>
      </section>
  );
}

export default AlertsOverview;