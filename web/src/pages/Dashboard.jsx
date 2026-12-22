import { useEffect, useState } from "react";
import {
  PawPrint,
  Bell,
  Map,
  FileText,
} from "lucide-react";
import EarlyWarningAlerts from "../components/EarlyWarningAlerts";
import AlertsOverview from "../components/AlertsOverview";
import SightingsOverview from "../components/SightingsOverview";
import "./Dashboard.css";
import { apiFetch } from "../services/apiClient";

function Dashboard({ refreshKey = 0 }) {
  const [dashboardStats, setDashboardStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchDashboardStats = async () => {
      try {
        const response = await apiFetch(
          "http://localhost:5000/api/dashboard/stats"
        );

        if (!response.ok) {
          throw new Error("Failed to load dashboard statistics");
        }

        const data = await response.json();

        if (!cancelled) {
          setDashboardStats(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchDashboardStats();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const stats = [
    {
      title: "Total Elephants",
      value: dashboardStats?.totalElephants ?? 0,
      icon: PawPrint,
    },
    {
      title: "Active Alerts",
      value: dashboardStats?.activeAlerts ?? 0,
      icon: Bell,
    },
    {
      title: "Risk Zones",
      value: dashboardStats?.riskZones ?? 0,
      icon: Map,
    },
    {
      title: "Total Sightings",
      value: dashboardStats?.totalReports ?? 0,
      icon: FileText,
    },
  ];

  return (
    <div className="dashboard">
      <div className="welcome">
        <h1>Welcome to ElephantGuard 🐘</h1>
        <p>Monitor elephant movements and wildlife safety.</p>
      </div>

      {loading && <p>Loading dashboard statistics...</p>}

      {error && (
        <p style={{ color: "red" }}>
          Error: {error}
        </p>
      )}

      <div className="stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="stat-card" key={stat.title}>
              <div className="stat-icon">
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

      <div className="tracking-card">
        <h3>Elephant Tracking Overview</h3>

        <div className="map-placeholder">
          <Map size={48} />
          <p>Live Tracking Map</p>
          <span>Map integration coming soon</span>
        </div>
      </div>

      <AlertsOverview />
      <EarlyWarningAlerts />
      <SightingsOverview />
    </div>
  );
}

export default Dashboard;
