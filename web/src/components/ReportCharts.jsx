import {
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from "recharts";

import {
    BarChart3,
    ChartPie,
} from "lucide-react";

import "./ReportCharts.css";

const COLORS = {
    green: "#238457",
    red: "#dc2626",
    amber: "#f59e0b",
    blue: "#2563eb",
    gray: "#94a3b8",
    purple: "#7c3aed",
};

const FALLBACK_COLORS = [
    COLORS.green,
    COLORS.blue,
    COLORS.amber,
    COLORS.purple,
    COLORS.gray,
];

const STATUS_COLORS = {
    Active: COLORS.red,
    Resolved: COLORS.green,
};

const SEVERITY_COLORS = {
    High: COLORS.red,
    Medium: COLORS.amber,
    Low: COLORS.green,
};

const SOURCE_COLORS = {
    GPS_AUTO: COLORS.green,
    Manual: COLORS.amber,
};

const NOTIFICATION_COLORS = {
    Read: COLORS.green,
    Unread: COLORS.amber,
};

const TOOLTIP_STYLE = {
    borderRadius: "10px",
    border: "1px solid #e1e9e4",
    fontSize: "13px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
};

function safeNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) && number >= 0
        ? number
        : 0;
}

function normalizeDistribution(items = []) {
    return items.map((item) => ({
        label: item.label || "Unknown",
        count: safeNumber(item.count),
    }));
}

function getColor(label, colorMap, index) {
    return (
        colorMap[label] ||
        FALLBACK_COLORS[
        index % FALLBACK_COLORS.length
            ]
    );
}

function ChartCard({ title, description, children }) {
    return (
        <article className="report-chart-card">
            <div className="report-chart-header">
                <h3>{title}</h3>
                {description && <p>{description}</p>}
            </div>

            {children}
        </article>
    );
}

function EmptyChart() {
    return (
        <div className="report-chart-empty">
            <ChartPie size={34} />
            <p>No chart data available.</p>
        </div>
    );
}

// Reusable donut chart
function DistributionDonut({
                               items,
                               colorMap,
                               centerLabel = "Total",
                               centerValue,
                           }) {
    const total = items.reduce(
        (sum, item) => sum + item.count,
        0
    );

    const visibleItems = items.filter(
        (item) => item.count > 0
    );

    if (total === 0) {
        return <EmptyChart />;
    }

    return (
        <>
            <div className="report-donut-wrapper">
                <ResponsiveContainer
                    width="100%"
                    height={240}
                >
                    <PieChart>
                        <Pie
                            data={visibleItems}
                            dataKey="count"
                            nameKey="label"
                            cx="50%"
                            cy="50%"
                            innerRadius="58%"
                            outerRadius="82%"
                            stroke="none"
                            isAnimationActive={false}
                        >
                            {visibleItems.map((item, index) => (
                                <Cell
                                    key={item.label}
                                    fill={getColor(
                                        item.label,
                                        colorMap,
                                        index
                                    )}
                                />
                            ))}
                        </Pie>

                        <Tooltip
                            contentStyle={TOOLTIP_STYLE}
                        />
                    </PieChart>
                </ResponsiveContainer>

                <div className="report-donut-center">
                    <strong>
                        {centerValue ??
                            total.toLocaleString()}
                    </strong>

                    <span>{centerLabel}</span>
                </div>
            </div>

            <div className="report-chart-legend">
                {items.map((item, index) => (
                    <div
                        className="report-chart-legend-row"
                        key={item.label}
                    >
                        <span
                            className="report-chart-color"
                            style={{
                                backgroundColor: getColor(
                                    item.label,
                                    colorMap,
                                    index
                                ),
                            }}
                        />

                        <span className="report-chart-label">
                            {item.label}
                        </span>

                        <strong>
                            {item.count.toLocaleString()}
                        </strong>

                        <span className="report-chart-percent">
                            {(
                                item.count / total * 100
                            ).toFixed(1)}%
                        </span>
                    </div>
                ))}
            </div>
        </>
    );
}

// Alert severity bar chart
function SeverityChart({ items }) {
    if (!items.some((item) => item.count > 0)) {
        return <EmptyChart />;
    }

    return (
        <div className="report-bar-wrapper">
            <ResponsiveContainer
                width="100%"
                height={290}
            >
                <BarChart
                    data={items}
                    margin={{
                        top: 15,
                        right: 10,
                        bottom: 10,
                        left: -20,
                    }}
                >
                    <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e1e9e4"
                    />

                    <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                    />

                    <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                    />

                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                    />

                    <Bar
                        dataKey="count"
                        name="Alerts"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={55}
                        isAnimationActive={false}
                    >
                        {items.map((item, index) => (
                            <Cell
                                key={item.label}
                                fill={getColor(
                                    item.label,
                                    SEVERITY_COLORS,
                                    index
                                )}
                            />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

// Elephant movement comparison
function MovementChart({ elephants }) {
    const data = elephants.map((elephant) => ({
        name: elephant.elephant_name ||
            `Elephant ${elephant.elephant_id}`,

        distance: safeNumber(
            elephant.total_distance_km
        ),
    }));

    if (!data.length) {
        return <EmptyChart />;
    }

    const chartHeight = Math.max(
        260,
        data.length * 48 + 50
    );

    return (
        <div className="report-bar-wrapper">
            <ResponsiveContainer
                width="100%"
                height={chartHeight}
            >
                <BarChart
                    data={data}
                    layout="vertical"
                    margin={{
                        top: 10,
                        right: 25,
                        bottom: 10,
                        left: 5,
                    }}
                >
                    <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="#e1e9e4"
                    />

                    <XAxis
                        type="number"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(value) =>
                            `${value} km`
                        }
                    />

                    <YAxis
                        type="category"
                        dataKey="name"
                        width={105}
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                    />

                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value) => [
                            `${Number(value).toFixed(3)} km`,
                            "Recorded distance",
                        ]}
                    />

                    <Bar
                        dataKey="distance"
                        fill={COLORS.green}
                        radius={[0, 6, 6, 0]}
                        maxBarSize={30}
                        isAnimationActive={false}
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

// Risk zone alert comparison
function RiskZoneChart({ riskZones }) {
    const data = riskZones.map((zone) => ({
        name: zone.zone_name ||
            `Zone ${zone.risk_zone_id}`,

        active: safeNumber(zone.active_alerts),

        resolved: safeNumber(zone.resolved_alerts),
    }));

    if (!data.length) {
        return <EmptyChart />;
    }

    return (
        <div className="report-bar-wrapper">
            <ResponsiveContainer
                width="100%"
                height={300}
            >
                <BarChart
                    data={data}
                    margin={{
                        top: 15,
                        right: 10,
                        bottom: 10,
                        left: -20,
                    }}
                >
                    <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e1e9e4"
                    />

                    <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                    />

                    <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                    />

                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                    />

                    <Legend
                        wrapperStyle={{ fontSize: 12 }}
                    />

                    <Bar
                        dataKey="active"
                        name="Active"
                        fill={COLORS.red}
                        radius={[5, 5, 0, 0]}
                        maxBarSize={38}
                        isAnimationActive={false}
                    />

                    <Bar
                        dataKey="resolved"
                        name="Resolved"
                        fill={COLORS.green}
                        radius={[5, 5, 0, 0]}
                        maxBarSize={38}
                        isAnimationActive={false}
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function ReportCharts({
                          alerts,
                          movements,
                          riskZones = [],
                          notifications,
                      }) {
    const statusData = normalizeDistribution(
        alerts?.by_status ?? []
    );

    const severityDistribution = normalizeDistribution(
        alerts?.by_severity ?? []
    );

    const severityData = [
        ...["High", "Medium", "Low"].map((label) => ({
            label,
            count: severityDistribution.find(
                (item) => item.label === label
            )?.count ?? 0,
        })),

        ...severityDistribution.filter(
            (item) =>
                !["High", "Medium", "Low"].includes(
                    item.label
                )
        ),
    ];

    const sourceData = normalizeDistribution(
        alerts?.by_source ?? []
    );

    const notificationData = [
        {
            label: "Read",
            count: safeNumber(
                notifications?.read_notifications
            ),
        },
        {
            label: "Unread",
            count: safeNumber(
                notifications?.unread_notifications
            ),
        },
    ];

    const readPercentage = safeNumber(
        notifications?.read_percentage
    );

    return (
        <section className="report-charts-section">
            <div className="report-charts-heading">
                <BarChart3 size={24} />

                <div>
                    <h2>Visual Analytics</h2>
                    <p>
                        Monitoring statistics and
                        recorded activity comparisons.
                    </p>
                </div>
            </div>

            <div className="report-charts-grid">
                <ChartCard
                    title="Alert Status Distribution"
                    description="Current status of recorded alerts"
                >
                    <DistributionDonut
                        items={statusData}
                        colorMap={STATUS_COLORS}
                        centerLabel="Total alerts"
                    />
                </ChartCard>

                <ChartCard
                    title="Alert Severity Distribution"
                    description="Alerts grouped by severity level"
                >
                    <SeverityChart
                        items={severityData}
                    />
                </ChartCard>

                <ChartCard
                    title="Alert Source Distribution"
                    description="Automatic and manual alerts"
                >
                    <DistributionDonut
                        items={sourceData}
                        colorMap={SOURCE_COLORS}
                        centerLabel="Total alerts"
                    />
                </ChartCard>

                <ChartCard
                    title="Notification Read Status"
                    description="Read and unread notifications"
                >
                    <DistributionDonut
                        items={notificationData}
                        colorMap={NOTIFICATION_COLORS}
                        centerLabel="Read rate"
                        centerValue={`${readPercentage}%`}
                    />
                </ChartCard>

                <ChartCard
                    title="Elephant Movement Comparison"
                    description="Estimated recorded distance in kilometers"
                >
                    <MovementChart
                        elephants={
                            movements?.elephants ?? []
                        }
                    />

                    <p className="report-chart-note">
                        Distance is estimated from
                        consecutive GPS records.
                    </p>
                </ChartCard>

                <ChartCard
                    title="Risk Zone Alert Comparison"
                    description="Active and resolved zone-linked alerts"
                >
                    <RiskZoneChart
                        riskZones={riskZones}
                    />

                    <p className="report-chart-note">
                        Historical alert records, not
                        current elephant occupancy.
                    </p>
                </ChartCard>
            </div>
        </section>
    );
}

export default ReportCharts;