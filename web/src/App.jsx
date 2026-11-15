import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  PawPrint,
  Map,
  Bell,
  FileText,
  Settings,
  Leaf,
  Menu,
} from "lucide-react";
import "./App.css";
import Elephants from "./pages/Elephants";
import TrackingMap from "./pages/TrackingMap";

const menuItems = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Elephants", icon: PawPrint },
  { name: "Tracking Map", icon: Map },
  { name: "Alerts", icon: Bell },
  { name: "Reports", icon: FileText },
  { name: "Settings", icon: Settings },
];

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  const [dashboardStats, setDashboardStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  const fetchDashboardStats = async () => {
    try {
      const response = await fetch(
        "http://localhost:5000/api/dashboard/stats"
      );

      if (!response.ok) {
        throw new Error("Failed to load dashboard statistics");
      }

      const data = await response.json();
      setDashboardStats(data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const stats = [
    {
      title: "Total Elephants",
      value: dashboardStats?.totalElephants ?? 0,
      icon: PawPrint
    },
    {
      title: "Active Alerts",
      value: dashboardStats?.activeAlerts ?? 0,
      icon: Bell
    },
    {
      title: "Risk Zones",
      value: dashboardStats?.riskZones ?? 0,
      icon: Map
    },
    {
      title: "Total Reports",
      value: dashboardStats?.totalReports ?? 0,
      icon: FileText
    }
  ];

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="logo">
          <Leaf size={28} />
          <span>ElephantGuard</span>
        </div>

        <nav className="navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`nav-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.name);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={20} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          Wildlife Monitoring System
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button
            className="menu-button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle menu"
          >
            <Menu size={24} />
          </button>

          <h2>{activePage}</h2>

          <div className="admin-profile">
            <Bell size={21} />
            <span>Admin</span>
          </div>
        </header>

        {activePage === "Dashboard" ? (
          <div className="dashboard">
            <div className="welcome">
              <h1>Welcome to ElephantGuard 🐘</h1>
              <p>
                Monitor elephant movements and wildlife safety.
              </p>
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
          </div>
        ) : activePage === "Elephants" ? (
          <Elephants onDataChanged={fetchDashboardStats} />
        ) : activePage === "Tracking Map" ? (
          <TrackingMap />
        ) : ( 
          <div className="page-placeholder">
            <h2>{activePage}</h2>
            <p>This module will be developed next.</p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
