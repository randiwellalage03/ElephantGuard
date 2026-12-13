import { useEffect, useState, useRef, useCallback } from "react";
import {
  Bell,
  BellRing,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
} from "lucide-react";

import "./AlertsOverview.css";

const API_URL =
  "http://localhost:5000/api/alerts/summary";
  const REFRESH_INTERVAL = 30000;

function AlertsOverview() {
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
    const response = await fetch(API_URL, {
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error("Failed to load alerts summary");
    }

    const data = await response.json();

    if (!data.success || !data.summary) {
      throw new Error("Invalid summary response");
    }

    setSummary(data.summary);
    setLastUpdated(new Date());
    setError("");
  } catch (err) {
    if (err.name !== "AbortError") {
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
}, [fetchSummary]);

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
            loading || refreshing
                ? "overview-spinning"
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

      <div className="overview-auto-refresh">
        <span className="overview-live-dot"></span>

        <span>
            Auto-refresh enabled · Every 30s
        </span>

        {refreshing && (
            <span className="overview-refreshing-text">
            Updating...
            </span>
        )}
      </div>

      {loading ? (
        <p className="overview-loading">
          Loading alerts summary...
        </p>
      ) : error && !summary ? (
        <p className="overview-error" role="alert">
          {error}
        </p>
      ) : (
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

        {error && summary && (
            <p className="overview-error" role="alert">
                Refresh failed. Showing last saved results.
            </p>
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