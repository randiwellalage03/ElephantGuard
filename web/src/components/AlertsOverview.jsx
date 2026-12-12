import { useEffect, useState } from "react";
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

function AlertsOverview() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSummary = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to load alerts summary");
      }

      const data = await response.json();

      if (!data.success || !data.summary) {
        throw new Error("Invalid summary response");
      }

      setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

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
          onClick={fetchSummary}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? "overview-spinning" : ""}
          />

          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {loading ? (
        <p className="overview-loading">
          Loading alerts summary...
        </p>
      ) : error ? (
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

      <p className="overview-demo-note">
        Statistics based on saved demo monitoring alerts.
      </p>
    </section>
  );
}

export default AlertsOverview;