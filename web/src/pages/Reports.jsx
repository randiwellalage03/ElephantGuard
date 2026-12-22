import { useEffect, useState } from "react";

import {
    BarChart3,
    PawPrint,
    MapPin,
    Route,
    Bell,
    AlertTriangle,
    CheckCircle,
    RefreshCw,
    AlertCircle,
    FileText,
    Satellite,
    BellRing,
} from "lucide-react";

import "./Reports.css";
import { apiFetch } from "../services/apiClient";

import ReportCharts from "../components/ReportCharts";
import ReportFilters from "../components/ReportFilters";
import ReportExport from "../components/ReportExport";

const API_URL = "http://localhost:5000/api/reports";

const REPORT_ENDPOINTS = [
    "overview",
    "elephants",
    "movements",
    "alerts",
    "risk-zones",
    "notifications",
];

function formatNumber(value) {
    if (value === null || value === undefined) {
        return "—";
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number.toLocaleString()
        : "—";
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleString();
}

function StatCard({ label, value, icon: Icon, tone = "green" }) {
    return (
        <div className="reports-stat-card">
            <div className={`reports-stat-icon ${tone}`}>
                <Icon size={22} />
            </div>

            <div>
                <p>{label}</p>
                <h3>{formatNumber(value)}</h3>
            </div>
        </div>
    );
}

function ReportSection({ title, icon: Icon, children }) {
    return (
        <section className="reports-section">
            <div className="reports-section-header">
                <Icon size={21} />
                <h3>{title}</h3>
            </div>

            {children}
        </section>
    );
}

function ReportTable({ columns, rows, rowKey }) {
    if (!rows.length) {
        return (
            <div className="reports-empty">
                <FileText size={28} />
                <p>No report records available.</p>
            </div>
        );
    }

    return (
        <div className="reports-table-wrapper">
            <table className="reports-table">
                <thead>
                <tr>
                    {columns.map((column) => (
                        <th key={column.key} scope="col">
                            {column.label}
                        </th>
                    ))}
                </tr>
                </thead>

                <tbody>
                {rows.map((row) => (
                    <tr key={row[rowKey]}>
                        {columns.map((column) => (
                            <td key={column.key}>
                                {column.render
                                    ? column.render(row)
                                    : row[column.key] ?? "—"}
                            </td>
                        ))}
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
}

function DistributionList({ title, items }) {
    return (
        <div className="reports-distribution">
            <h4>{title}</h4>

            {items.length === 0 ? (
                <p className="reports-muted">
                    No data available.
                </p>
            ) : (
                items.map((item) => (
                    <div
                        className="reports-distribution-row"
                        key={item.label}
                    >
                        <span>{item.label}</span>
                        <strong>
                            {formatNumber(item.count)}
                        </strong>
                    </div>
                ))
            )}
        </div>
    );
}


function Reports() {
    const [reports, setReports] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const [requestedFilters, setRequestedFilters] =
        useState({});

    const [displayedFilters, setDisplayedFilters] =
        useState({});

    useEffect(() => {
        const controller = new AbortController();

        async function fetchReports() {
            setLoading(true);
            setError("");

            try {
                const query = new URLSearchParams(
                    requestedFilters
                ).toString();

                const suffix = query ? `?${query}` : "";

                const results = await Promise.all(
                    REPORT_ENDPOINTS.map(async (endpoint) => {
                        const response = await apiFetch(
                            `${API_URL}/${endpoint}${suffix}`,
                            {
                                signal: controller.signal,
                                cache: "no-store",
                            }
                        );

                        if (!response.ok) {
                            throw new Error(
                                `Failed to load ${endpoint} report`
                            );
                        }

                        const result = await response.json();

                        if (!result.success || !result.data) {
                            throw new Error(
                                `Invalid ${endpoint} report response`
                            );
                        }

                        // Verify the returned filter parameters
                        for (const key of [
                            "start_date",
                            "end_date",
                            "elephant_id",
                        ]) {
                            if (
                                String(result.filters?.[key] ?? "") !==
                                String(requestedFilters[key] ?? "")
                            ) {
                                throw new Error(
                                    `Filter mismatch in ${endpoint} report`
                                );
                            }
                        }

                        return [endpoint, result.data];
                    })
                );

                if (controller.signal.aborted) return;

                setReports(Object.fromEntries(results));
                setDisplayedFilters(requestedFilters);
                setLastUpdated(new Date());

            } catch (err) {
                if (controller.signal.aborted) return;

                console.error("Reports fetch error:", err);

                setError(
                    "Unable to load reports. Please check the server and try again."
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchReports();

        return () => controller.abort();

    }, [refreshKey, requestedFilters]);

    function refreshReports() {
        setRefreshKey((previous) => previous + 1);
    }

    function applyReportFilters(filters) {
        setLoading(true);
        setRequestedFilters(filters);
    }

    const overview = reports?.overview;
    const elephants = reports?.elephants?.elephants ?? [];
    const movements = reports?.movements;
    const alerts = reports?.alerts;
    const riskZones = reports?.["risk-zones"]?.risk_zones ?? [];
    const notifications = reports?.notifications;
    const appliedElephant = displayedFilters.elephant_id
        ? elephants.find(
            (elephant) =>
                String(elephant.elephant_id) ===
                displayedFilters.elephant_id
        )?.elephant_name ??
        `Elephant #${displayedFilters.elephant_id}`
        : "All Elephants";

    const appliedDateRange = displayedFilters.start_date
        ? `${displayedFilters.start_date} to ${displayedFilters.end_date}`
        : "All Time";

    return (
        <div className="reports-page">
            <header className="reports-header">
                <div>
                    <div className="reports-title">
                        <BarChart3 size={28} />
                        <h1>Reports & Analytics</h1>
                    </div>

                    <p>
                        Elephant monitoring statistics and
                        historical insights.
                    </p>

                    {lastUpdated && (
                        <span className="reports-last-updated">
                            Last updated: {formatDate(lastUpdated)}
                        </span>
                    )}
                </div>

                <button
                    type="button"
                    className="reports-refresh-button"
                    onClick={refreshReports}
                    disabled={loading}
                >
                    <RefreshCw
                        size={17}
                        className={loading ? "reports-spin" : ""}
                    />

                    {loading ? "Loading..." : "Refresh Reports"}
                </button>
            </header>

            <ReportFilters
                loading={loading}
                onApply={applyReportFilters}
            />

            {reports && (
                <div
                    className="reports-filter-summary"
                    role="status"
                >
                    <div>
                        <strong>Showing:</strong>{" "}
                        {appliedDateRange} · {appliedElephant}

                        {loading && (
                            <span> (Updating reports...)</span>
                        )}
                    </div>

                    <small>
                        Elephant and risk zone totals describe
                        configured records. Activity counts use
                        the applied filters and current statuses.
                    </small>
                </div>
            )}

            {reports && (
                <ReportExport
                    reports={reports}
                    filters={displayedFilters}
                    elephantName={appliedElephant}
                    lastUpdated={lastUpdated}
                    disabled={loading || Boolean(error)}
                />
            )}

            {error && (
                <div className="reports-error" role="alert">
                    <AlertCircle size={22} />

                    <div>
                        <strong>Reports unavailable</strong>
                        <p>{error}</p>

                        {reports && (
                            <p>
                                Showing the last successfully
                                loaded reports.
                            </p>
                        )}
                    </div>
                </div>
            )}

            {loading && !reports && (
                <div className="reports-loading" role="status">
                    <RefreshCw
                        size={30}
                        className="reports-spin"
                    />
                    <p>Loading monitoring reports...</p>
                </div>
            )}

            {reports && (
                <>
                    {Object.keys(displayedFilters).length > 0 &&
                        overview.total_gps_records === 0 &&
                        overview.total_alerts === 0 &&
                        overview.total_notifications === 0 && (
                            <div
                                className="reports-filter-empty"
                                role="status"
                            >
                                <FileText size={22} />

                                <div>
                                    <strong>
                                        No activity matches these filters
                                    </strong>

                                    <p>
                                        Try a wider date range or choose
                                        another elephant. Configured
                                        records are still shown.
                                    </p>
                                </div>
                            </div>
                        )}

                    <div className="reports-stat-grid">

                    <StatCard
                            label="Total Elephants"
                            value={overview.total_elephants}
                            icon={PawPrint}
                        />

                        <StatCard
                            label="GPS Records"
                            value={overview.total_gps_records}
                            icon={Satellite}
                            tone="blue"
                        />

                        <StatCard
                            label="Risk Zones"
                            value={overview.total_risk_zones}
                            icon={MapPin}
                            tone="amber"
                        />

                        <StatCard
                            label="Total Alerts"
                            value={overview.total_alerts}
                            icon={Bell}
                        />

                        <StatCard
                            label="Active Alerts"
                            value={overview.active_alerts}
                            icon={BellRing}
                            tone="amber"
                        />

                        <StatCard
                            label="Resolved Alerts"
                            value={overview.resolved_alerts}
                            icon={CheckCircle}
                        />

                        <StatCard
                            label="Active High Risk"
                            value={overview.active_high_risk_alerts}
                            icon={AlertTriangle}
                            tone="red"
                        />

                        <StatCard
                            label="Notifications"
                            value={overview.total_notifications}
                            icon={BellRing}
                            tone="blue"
                        />
                    </div>

                    <ReportCharts
                        alerts={alerts}
                        movements={movements}
                        riskZones={riskZones}
                        notifications={notifications}
                    />

                    <ReportSection
                        title="Elephant Analytics"
                        icon={PawPrint}
                    >
                        <ReportTable
                            rows={elephants}
                            rowKey="elephant_id"
                            columns={[
                                {
                                    key: "elephant_name",
                                    label: "Elephant",
                                },
                                {
                                    key: "gps_record_count",
                                    label: "GPS Records",
                                },
                                {
                                    key: "total_alerts",
                                    label: "Total Alerts",
                                },
                                {
                                    key: "active_alerts",
                                    label: "Active",
                                },
                                {
                                    key: "resolved_alerts",
                                    label: "Resolved",
                                },
                                {
                                    key: "last_recorded_at",
                                    label: "Last GPS Record",
                                    render: (row) =>
                                        formatDate(row.last_recorded_at),
                                },
                            ]}
                        />
                    </ReportSection>

                    <ReportSection
                        title="GPS Movement Analytics"
                        icon={Route}
                    >
                        <div className="reports-highlight-grid">
                            <div>
                                <span>Total Recorded Distance</span>
                                <strong>
                                    {formatNumber(
                                        movements.total_distance_km
                                    )} km
                                </strong>
                            </div>

                            <div>
                                <span>Total GPS Records</span>
                                <strong>
                                    {formatNumber(
                                        movements.total_gps_records
                                    )}
                                </strong>
                            </div>
                        </div>

                        <ReportTable
                            rows={movements.elephants ?? []}
                            rowKey="elephant_id"
                            columns={[
                                {
                                    key: "elephant_name",
                                    label: "Elephant",
                                },
                                {
                                    key: "gps_record_count",
                                    label: "GPS Records",
                                },
                                {
                                    key: "valid_gps_points",
                                    label: "Valid Points",
                                },
                                {
                                    key: "invalid_gps_points",
                                    label: "Invalid Points",
                                },
                                {
                                    key: "movement_segments",
                                    label: "Segments",
                                },
                                {
                                    key: "total_distance_km",
                                    label: "Distance (km)",
                                    render: (row) =>
                                        formatNumber(
                                            row.total_distance_km
                                        ),
                                },
                            ]}
                        />

                        <p className="reports-note">
                            Distances are estimates calculated
                            between consecutive recorded GPS
                            locations using the Haversine method.
                        </p>
                    </ReportSection>

                    <ReportSection
                        title="Alert Analytics"
                        icon={AlertTriangle}
                    >
                        <div className="reports-distribution-grid">
                            <DistributionList
                                title="Alert Status"
                                items={alerts.by_status ?? []}
                            />

                            <DistributionList
                                title="Alert Severity"
                                items={alerts.by_severity ?? []}
                            />

                            <DistributionList
                                title="Alert Source"
                                items={alerts.by_source ?? []}
                            />
                        </div>
                    </ReportSection>

                    <ReportSection
                        title="Risk Zone Analytics"
                        icon={MapPin}
                    >
                        <ReportTable
                            rows={riskZones}
                            rowKey="risk_zone_id"
                            columns={[
                                {
                                    key: "zone_name",
                                    label: "Risk Zone",
                                },
                                {
                                    key: "risk_level",
                                    label: "Risk Level",
                                    render: (row) => (
                                        <span
                                            className={
                                                "reports-risk " +
                                                String(
                                                    row.risk_level ?? ""
                                                ).toLowerCase()
                                            }
                                        >
                                            {row.risk_level ?? "Unknown"}
                                        </span>
                                    ),
                                },
                                {
                                    key: "total_alerts",
                                    label: "Total Alerts",
                                },
                                {
                                    key: "active_alerts",
                                    label: "Active",
                                },
                                {
                                    key: "resolved_alerts",
                                    label: "Resolved",
                                },
                                {
                                    key: "detected_elephants",
                                    label: "Detected Elephants",
                                },
                            ]}
                        />

                        <p className="reports-note">
                            Based on recorded zone-linked alerts,
                            not current elephant occupancy.
                        </p>
                    </ReportSection>

                    <ReportSection
                        title="Notification Analytics"
                        icon={BellRing}
                    >
                        <div className="reports-highlight-grid">
                            <div>
                                <span>Total Notifications</span>
                                <strong>
                                    {formatNumber(
                                        notifications.total_notifications
                                    )}
                                </strong>
                            </div>

                            <div>
                                <span>Read Notifications</span>
                                <strong>
                                    {formatNumber(
                                        notifications.read_notifications
                                    )}
                                </strong>
                            </div>

                            <div>
                                <span>Unread Notifications</span>
                                <strong>
                                    {formatNumber(
                                        notifications.unread_notifications
                                    )}
                                </strong>
                            </div>

                            <div>
                                <span>Read Percentage</span>
                                <strong>
                                    {notifications.total_notifications > 0
                                        ? `${formatNumber(
                                            notifications.read_percentage
                                        )}%`
                                        : "—"}
                                </strong>
                            </div>
                        </div>
                    </ReportSection>
                </>
            )}

            <footer className="reports-footer">
                <AlertCircle size={17} />

                <span>
                    Reports are generated from stored simulated
                    monitoring data. They do not represent live
                    emergency warnings.
                </span>
            </footer>
        </div>
    );
}

export default Reports;