import { useState } from "react";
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
import Dashboard from "./pages/Dashboard";
import Elephants from "./pages/Elephants";
import TrackingMap from "./pages/TrackingMap";
import Alerts from "./pages/Alerts";
import NotificationBell from "./components/NotificationBell";
import Reports from "./pages/Reports";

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
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);

  const handleDataChanged = () => {
    setDashboardRefreshKey((previous) => previous + 1);
  };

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
            <NotificationBell
                onViewAlerts={() => {
                  setActivePage("Alerts");
                  setSidebarOpen(false);
                }}
            />
            <span>Admin</span>
          </div>
        </header>

        {activePage === "Dashboard" ? (
          <Dashboard refreshKey={dashboardRefreshKey} />
        ) : activePage === "Elephants" ? (
          <Elephants onDataChanged={handleDataChanged} />
        ) : activePage === "Tracking Map" ? (
          <TrackingMap />
        ) : activePage === "Alerts" ? (
          <Alerts />
        ) :  activePage === "Reports" ? (
          <Reports />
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
