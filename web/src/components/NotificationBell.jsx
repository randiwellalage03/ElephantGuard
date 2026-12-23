import { useCallback, useEffect, useRef, useState } from "react";
import {
    Bell,
    BellOff,
    X,
    AlertTriangle,
    AlertCircle,
    RefreshCw,
    Clock,
    ArrowRight,
} from "lucide-react";

import "./NotificationBell.css";
import { apiFetch } from "../services/apiClient";
import {
    useRefreshPreferences,
} from "../context/RefreshPreferencesContext";

const API_URL = "http://localhost:5000/api/notifications";

function NotificationBell({ onViewAlerts }) {
    const { notificationRefreshSeconds } =
            useRefreshPreferences();

    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [updating, setUpdating] = useState(null);
    const [actionError, setActionError] = useState("");
    const containerRef = useRef(null);
    const bellRef = useRef(null);
    const lifetimeRef = useRef(null);
    const busyRef = useRef(false);

    // Serialize reads and writes; keep the last successful snapshot.
    const fetchNotifications = useCallback(async () => {
        const controller = lifetimeRef.current;
        if (!controller || controller.signal.aborted || busyRef.current) return;
        busyRef.current = true;
        setRefreshing(true);
        try {
            const options = { signal: controller.signal, cache: "no-store" };
            const listResponse = await apiFetch(API_URL, options);
            if (!listResponse.ok) throw new Error("Notification list failed");
            const listData = await listResponse.json();
            const countResponse = await apiFetch(`${API_URL}/unread-count`, options);
            if (!countResponse.ok) throw new Error("Unread count failed");
            const countData = await countResponse.json();
            if (listData.success !== true || countData.success !== true ||
                !Array.isArray(listData.notifications) ||
                !Number.isInteger(countData.unread_count) || countData.unread_count < 0) {
                throw new Error("Invalid notification response");
            }
            if (!controller.signal.aborted) {
                setNotifications(listData.notifications);
                setUnreadCount(countData.unread_count);
                setLastUpdated(new Date());
                setError("");
            }
        } catch (err) {
            if (!controller.signal.aborted) {
                console.error("Notification fetch error:", err);
                setError("Unable to load notifications. Please try again shortly.");
            }
        } finally {
            if (lifetimeRef.current === controller && !controller.signal.aborted) {
                busyRef.current = false;
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    // Notification component lifecycle
    useEffect(() => {
        const controller = new AbortController();

        lifetimeRef.current = controller;

        busyRef.current = false;

        fetchNotifications();

        return () => {
            controller.abort();

            lifetimeRef.current = null;

            busyRef.current = false;
        };

    }, [fetchNotifications]);

    // Dynamic automatic refresh timer
    useEffect(() => {
        const timer = setInterval(
            fetchNotifications,
            notificationRefreshSeconds * 1000
        );

        return () => {
            clearInterval(timer);
        };

    }, [
        fetchNotifications,
        notificationRefreshSeconds,
    ]);

    const markRead = async (id = null) => {
        const controller = lifetimeRef.current;
        if (!controller || controller.signal.aborted || busyRef.current) return;
        busyRef.current = true;
        setUpdating(id === null ? "all" : String(id));
        setActionError("");
        try {
            const endpoint = id === null ? "read-all" : `${encodeURIComponent(id)}/read`;
            const response = await apiFetch(`${API_URL}/${endpoint}`, {
                method: "PATCH", signal: controller.signal,
            });
            const data = await response.json();
            if (!response.ok || data.success !== true) {
                throw new Error("Read status update failed");
            }
        } catch (err) {
            if (!controller.signal.aborted) {
                console.error("Notification update error:", err);
                setActionError("Could not confirm the read update. Refresh and try again.");
            }
        } finally {
            if (lifetimeRef.current === controller && !controller.signal.aborted) {
                busyRef.current = false;
                // Reconcile with the server even if the PATCH response was lost.
                await fetchNotifications();
                if (!controller.signal.aborted) setUpdating(null);
            }
        }
    };

    // Close panel on outside click or Escape
    useEffect(() => {
        if (!isOpen) return;

        const handleOutsideClick = (event) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setIsOpen(false);
                bellRef.current?.focus();
            }
        };

        document.addEventListener(
            "pointerdown",
            handleOutsideClick
        );

        document.addEventListener(
            "keydown",
            handleKeyDown
        );

        return () => {
            document.removeEventListener(
                "pointerdown",
                handleOutsideClick
            );

            document.removeEventListener(
                "keydown",
                handleKeyDown
            );
        };
    }, [isOpen]);

    const togglePanel = () => {
        if (!isOpen) {
            fetchNotifications();
        }

        setIsOpen(!isOpen);
    };

    const handleViewAlerts = () => {
        setIsOpen(false);
        onViewAlerts?.();
    };

    const formatDate = (value) => {
        if (!value) return "Unknown time";

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? "Unknown time"
            : date.toLocaleString();
    };

    const getSeverity = (severity) => {
        const value = String(severity || "").toLowerCase();

        return ["high", "medium", "low"].includes(value)
            ? value
            : "unknown";
    };

    return (
        <div
            className="notification-container"
            ref={containerRef}
        >
            <button
                ref={bellRef}
                type="button"
                className={`notification-bell-btn ${
                    isOpen ? "notification-bell-active" : ""
                }`}
                onClick={togglePanel}
                aria-label={
                    unreadCount === null
                        ? "Notifications, unread count unavailable"
                        : `Notifications, ${unreadCount} unread`
                }
                aria-expanded={isOpen}
                aria-controls={
                    isOpen ? "notification-panel" : undefined
                }
                title="Notifications"
            >
                <Bell size={23} />

                {unreadCount > 0 && (
                    <span className="notification-count-badge">
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <section
                    id="notification-panel"
                    className="notification-panel"
                    aria-labelledby="notification-title"
                    aria-busy={loading || refreshing || updating !== null}
                >
                    <div className="notification-panel-header">
                        <div>
                            <h3 id="notification-title">
                                Notifications
                            </h3>

                            <p>
                                {unreadCount === null
                                    ? "Unread count unavailable"
                                    : `${unreadCount} unread notification${
                                        unreadCount === 1
                                            ? ""
                                            : "s"
                                    }`}
                            </p>
                        </div>

                        <div className="notification-header-actions">
                            <button
                                type="button"
                                className="notification-icon-btn"
                                aria-label="Refresh notifications"
                                title="Refresh notifications"
                                disabled={refreshing || updating !== null}
                                onClick={fetchNotifications}
                            >
                                <RefreshCw size={17} />
                            </button>

                            <button
                                type="button"
                                className="notification-icon-btn"
                                aria-label="Close notifications"
                                onClick={() => {
                                    setIsOpen(false);
                                    bellRef.current?.focus();
                                }}
                            >
                                <X size={20} />
                            </button>
                        </div>
                    </div>

                    <div className="notification-toolbar">
                        <span>
                            {refreshing
                                ? "Refreshing..."
                                : `Auto refresh: ${notificationRefreshSeconds}s`}
                        </span>
                        <button type="button" className="notification-read-btn"
                                disabled={!unreadCount || refreshing || updating !== null}
                                onClick={() => markRead()}>
                            {updating === "all" ? "Updating..." : "Mark all as read"}
                        </button>
                    </div>
                    {actionError && <p className="notification-action-error" role="alert">{actionError}</p>}
                    <div className="notification-panel-body">
                        {loading && (
                            <div
                                className="notification-state"
                                role="status"
                            >
                                <RefreshCw
                                    size={28}
                                    className="notification-spinner"
                                />

                                <p>Loading notifications...</p>
                            </div>
                        )}

                        {!loading && error && (
                            <div
                                className="notification-state notification-error"
                                role="alert"
                            >
                                <AlertCircle size={30} />

                                <h4>
                                    Unable to load notifications
                                </h4>

                                <p>{error}</p>

                                <button
                                    type="button"
                                    className="notification-retry-btn"
                                    disabled={refreshing || updating !== null}
                                    onClick={fetchNotifications}
                                >
                                    <RefreshCw size={15} />
                                    Retry
                                </button>

                                {notifications.length > 0 && (
                                    <p>
                                        Showing last loaded notifications.
                                    </p>
                                )}
                            </div>
                        )}

                        {!loading &&
                            !error &&
                            notifications.length === 0 && (
                                <div
                                    className="notification-state"
                                    role="status"
                                >
                                    <div className="notification-empty-icon">
                                        <BellOff size={30} />
                                    </div>

                                    <h4>No notifications yet</h4>

                                    <p>
                                        New elephant monitoring alerts
                                        will appear here.
                                    </p>
                                </div>
                            )}

                        {!loading &&
                            notifications.map((notification) => {
                                const severity = getSeverity(
                                    notification.severity
                                );

                                return (
                                    <article
                                        key={notification.id}
                                        className={`notification-item notification-${severity} ${
                                            notification.is_read
                                                ? "notification-read"
                                                : "notification-unread"
                                        }`}
                                    >
                                        <div className="notification-risk-icon">
                                            <AlertTriangle size={20} />
                                        </div>

                                        <div className="notification-item-content">
                                            <div className="notification-item-heading">
                                                <strong>
                                                    {notification.elephant_name ||
                                                        "Elephant Alert"}
                                                </strong>

                                                <span
                                                    className="notification-read-label"
                                                >
                                                    {notification.is_read
                                                        ? "Read"
                                                        : "Unread"}
                                                </span>
                                            </div>

                                            <span className="notification-severity">
                                                {severity === "unknown"
                                                    ? "Unknown severity"
                                                    : `${severity} risk`}
                                            </span>

                                            <p className="notification-message">
                                                {notification.message}
                                            </p>

                                            <div className="notification-item-meta">
                                                <span>
                                                    Alert #
                                                    {notification.alert_id}
                                                </span>

                                                <span>
                                                    Zone:{" "}
                                                    {notification.zone_name ||
                                                        "N/A"}
                                                </span>

                                                <span>
                                                    Status:{" "}
                                                    {notification.alert_status}
                                                </span>
                                            </div>

                                            <div className="notification-time">
                                                <Clock size={13} />

                                                <span>
                                                    {formatDate(
                                                        notification.created_at
                                                    )}
                                                </span>
                                            </div>
                                            {!notification.is_read && (
                                                <button type="button" className="notification-read-btn notification-individual-read"
                                                        disabled={refreshing || updating !== null}
                                                        onClick={() => markRead(notification.id)}>
                                                    {updating === String(notification.id) ? "Updating..." : "Mark as read"}
                                                </button>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                    </div>

                    <div className="notification-panel-footer">
                        <button
                            type="button"
                            className="notification-view-btn"
                            onClick={handleViewAlerts}
                        >
                            View all alerts
                            <ArrowRight size={16} />
                        </button>

                        <p>Last updated: {lastUpdated ? formatDate(lastUpdated) : "Not yet loaded"}</p>
                        <p>
                            Demo monitoring data only.
                            Not live emergency warnings.
                        </p>
                    </div>
                </section>
            )}
        </div>
    );
}

export default NotificationBell;