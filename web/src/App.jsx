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
  UsersRound,
  MapPin,
  Binoculars,
} from "lucide-react";

import "./App.css";
import Dashboard from "./pages/Dashboard";
import Elephants from "./pages/Elephants";
import TrackingMap from "./pages/TrackingMap";
import Alerts from "./pages/Alerts";
import NotificationBell from "./components/NotificationBell";
import Reports from "./pages/Reports";
import Users from "./pages/Users";
import RiskZones from "./pages/RiskZones";
import Sightings from "./pages/Sightings";
import SettingsPage from "./pages/Settings";

import { useAuth } from "./context/AuthContext";

const menuItems = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Elephants", icon: PawPrint },
  { name: "Tracking Map", icon: Map },
  { name: "Risk Zones", icon: MapPin },
  { name: "Sightings", icon: Binoculars },
  { name: "Alerts", icon: Bell },
  { name: "Reports", icon: FileText },
  { name: "User Management", icon: UsersRound },
  { name: "Settings", icon: Settings },
];

function App() {
  const [activePage, setActivePage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dashboardRefreshKey, setDashboardRefreshKey] = useState(0);
  const [profileOverride, setProfileOverride] = useState(null);
  const {
    user,
    isAdmin,
    signOut,
    signingOut,
    logoutError,
  } = useAuth();

  const handleDataChanged = () => {
    setDashboardRefreshKey((previous) => previous + 1);
  };

  const visibleMenuItems = menuItems.filter(
      (item) =>
          isAdmin ||
          !["Users", "User Management"].includes(item.name)
  );

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="logo">
          <Leaf size={28} />
          <span>ElephantGuard</span>
        </div>

        <nav className="navigation">
          {visibleMenuItems.map((item) => {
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
            <div className="eg-auth-user">
              <strong>
                {profileOverride?.id === user.id
                    ? profileOverride.full_name
                    : user.full_name}
              </strong>

              <span className="eg-auth-role">
                {user.role}
              </span>
            </div>

            <button
                className="eg-sign-out-btn"
                onClick={signOut}
                disabled={signingOut}
            >
              {signingOut ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </header>

        {logoutError && (
            <div className="eg-logout-error" role="alert">
              {logoutError}
            </div>
        )}

        {activePage === "Dashboard" ? (
          <Dashboard refreshKey={dashboardRefreshKey} />
        ) : activePage === "Elephants" ? (
          <Elephants onDataChanged={handleDataChanged} />
        ) : activePage === "Tracking Map" ? (
            <TrackingMap />
        ) : activePage === "Risk Zones" ? (
            <RiskZones />
        ) : activePage === "Sightings" ? (
            <Sightings onDataChanged={handleDataChanged} />
        ) : activePage === "Alerts" ? (
            <Alerts />
        ) : activePage === "Reports" ? (
            <Reports />
        ) : activePage === "Settings" ? (
            <SettingsPage
                onProfileUpdated={setProfileOverride}
            />
        ) : activePage === "User Management" && isAdmin ? (
            <Users />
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
