const pool = require("../config/db");

// Convert timestamps into Sri Lanka calendar dates
function reportDate(column) {
    return `CASE
        WHEN pg_typeof(${column}) =
            'timestamp with time zone'::regtype
        THEN (${column} AT TIME ZONE 'Asia/Colombo')::date
        ELSE ${column}::date
    END`;
}

// Shared filtering logic for all reports
async function queryReport(query, filters = {}) {
    const scope = `
        WITH params AS (
            SELECT
                $1::date AS start_date,
                $2::date AS end_date,
                $3::bigint AS elephant_id
        ),

        filtered_elephants AS (
            SELECT e.*
            FROM public.elephants e
            CROSS JOIN params p
            WHERE (
                p.elephant_id IS NULL
                OR e.id = p.elephant_id
            )
        ),

        filtered_gps AS (
            SELECT el.*
            FROM public.elephant_locations el
            CROSS JOIN params p
            WHERE (
                p.elephant_id IS NULL
                OR el.elephant_id = p.elephant_id
            )
            AND (
                p.start_date IS NULL
                OR ${reportDate("el.recorded_at")} >= p.start_date
            )
            AND (
                p.end_date IS NULL
                OR ${reportDate("el.recorded_at")} <= p.end_date
            )
        ),

        filtered_alerts AS (
            SELECT a.*
            FROM public.alerts a
            CROSS JOIN params p
            WHERE (
                p.elephant_id IS NULL
                OR a.elephant_id = p.elephant_id
            )
            AND (
                p.start_date IS NULL
                OR ${reportDate("a.created_at")} >= p.start_date
            )
            AND (
                p.end_date IS NULL
                OR ${reportDate("a.created_at")} <= p.end_date
            )
        ),

        filtered_notifications AS (
            SELECT n.*
            FROM public.notifications n
            LEFT JOIN public.alerts a
                ON a.id = n.alert_id
            CROSS JOIN params p
            WHERE (
                p.elephant_id IS NULL
                OR a.elephant_id = p.elephant_id
            )
            AND (
                p.start_date IS NULL
                OR ${reportDate("n.created_at")} >= p.start_date
            )
            AND (
                p.end_date IS NULL
                OR ${reportDate("n.created_at")} <= p.end_date
            )
        )
    `;

    return pool.query(scope + query, [
        filters.startDate ?? null,
        filters.endDate ?? null,
        filters.elephantId ?? null,
    ]);
}

// 01. Overview Analytics
async function getOverview(filters = {}) {
    const result = await queryReport(`
        SELECT
            (SELECT COUNT(*) FROM filtered_elephants)
                AS total_elephants,

            (SELECT COUNT(*) FROM filtered_gps)
                AS total_gps_records,

            (SELECT COUNT(*) FROM public.risk_zones)
                AS total_risk_zones,

            (SELECT COUNT(*) FROM filtered_alerts)
                AS total_alerts,

            (SELECT COUNT(*) FROM filtered_alerts
                WHERE status = 'Active')
                AS active_alerts,

            (SELECT COUNT(*) FROM filtered_alerts
                WHERE status = 'Resolved')
                AS resolved_alerts,

            (SELECT COUNT(*) FROM filtered_alerts
                WHERE severity = 'High'
                AND status = 'Active')
                AS active_high_risk_alerts,

            (SELECT COUNT(*) FROM filtered_notifications)
                AS total_notifications,

            (SELECT COUNT(*) FROM filtered_notifications
                WHERE is_read = FALSE)
                AS unread_notifications,

            (SELECT COUNT(*) FROM filtered_notifications
                WHERE is_read = TRUE)
                AS read_notifications
    `, filters);

    return Object.fromEntries(
        Object.entries(result.rows[0]).map(
            ([key, value]) => [key, Number(value)]
        )
    );
}

// 02. Alert Analytics
async function getAlertAnalytics(filters = {}) {
    const result = await queryReport(`
        SELECT
            status,
            severity,
            alert_source,
            COUNT(*) AS alert_count
        FROM filtered_alerts
        GROUP BY status, severity, alert_source
    `, filters);

    const byStatus = new Map();
    const bySeverity = new Map();
    const bySource = new Map();

    let totalAlerts = 0;

    for (const row of result.rows) {
        const count = Number(row.alert_count);
        totalAlerts += count;

        const status = row.status || "Unknown";
        const severity = row.severity || "Unknown";
        const source = row.alert_source || "Unknown";

        byStatus.set(
            status,
            (byStatus.get(status) || 0) + count
        );

        bySeverity.set(
            severity,
            (bySeverity.get(severity) || 0) + count
        );

        bySource.set(
            source,
            (bySource.get(source) || 0) + count
        );
    }

    const toDistribution = (map) =>
        Array.from(map, ([label, count]) => ({
            label,
            count,
        })).sort(
            (a, b) =>
                b.count - a.count ||
                a.label.localeCompare(b.label)
        );

    return {
        total_alerts: totalAlerts,
        by_status: toDistribution(byStatus),
        by_severity: toDistribution(bySeverity),
        by_source: toDistribution(bySource),
    };
}

// 03. Notification Analytics
async function getNotificationAnalytics(filters = {}) {
    const result = await queryReport(`
        SELECT
            COUNT(*) AS total_notifications,

            COUNT(*) FILTER (
                WHERE is_read = TRUE
            ) AS read_notifications,

            COUNT(*) FILTER (
                WHERE is_read = FALSE
            ) AS unread_notifications,

            COALESCE(
                ROUND(
                    100.0 * COUNT(*) FILTER (
                        WHERE is_read = TRUE
                    ) / NULLIF(COUNT(*), 0),
                    2
                ),
                0
            ) AS read_percentage

        FROM filtered_notifications
    `, filters);

    return Object.fromEntries(
        Object.entries(result.rows[0]).map(
            ([key, value]) => [key, Number(value)]
        )
    );
}

// 04. Elephant Analytics
async function getElephantAnalytics(filters = {}) {
    const result = await queryReport(`
        , gps_stats AS (
            SELECT
                elephant_id,
                COUNT(*) AS gps_record_count,
                MAX(recorded_at) AS last_recorded_at
            FROM filtered_gps
            GROUP BY elephant_id
        ),

        alert_stats AS (
            SELECT
                elephant_id,
                COUNT(*) AS total_alerts,

                COUNT(*) FILTER (
                    WHERE status = 'Active'
                ) AS active_alerts,

                COUNT(*) FILTER (
                    WHERE status = 'Resolved'
                ) AS resolved_alerts

            FROM filtered_alerts
            GROUP BY elephant_id
        ),

        latest_locations AS (
            SELECT DISTINCT ON (elephant_id)
                elephant_id,
                latitude,
                longitude,
                recorded_at

            FROM filtered_gps
            WHERE recorded_at IS NOT NULL

            ORDER BY
                elephant_id,
                recorded_at DESC,
                id DESC
        )

        SELECT
            e.id AS elephant_id,
            e.name AS elephant_name,

            COALESCE(g.gps_record_count, 0)
                AS gps_record_count,

            g.last_recorded_at,

            l.latitude AS latest_latitude,
            l.longitude AS latest_longitude,

            COALESCE(a.total_alerts, 0)
                AS total_alerts,

            COALESCE(a.active_alerts, 0)
                AS active_alerts,

            COALESCE(a.resolved_alerts, 0)
                AS resolved_alerts

        FROM filtered_elephants e

        LEFT JOIN gps_stats g
            ON e.id = g.elephant_id

        LEFT JOIN alert_stats a
            ON e.id = a.elephant_id

        LEFT JOIN latest_locations l
            ON e.id = l.elephant_id

        ORDER BY e.name, e.id
    `, filters);

    const elephants = result.rows.map((row) => ({
        ...row,
        gps_record_count: Number(row.gps_record_count),
        total_alerts: Number(row.total_alerts),
        active_alerts: Number(row.active_alerts),
        resolved_alerts: Number(row.resolved_alerts),
    }));

    return {
        total_elephants: elephants.length,
        elephants,
    };
}

// Haversine distance calculation
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const earthRadius = 6371000;

    const toRadians = (degrees) =>
        degrees * Math.PI / 180;

    const deltaLat = toRadians(lat2 - lat1);
    const deltaLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(deltaLon / 2) ** 2;

    const safeA = Math.min(1, Math.max(0, a));

    const c = 2 * Math.atan2(
        Math.sqrt(safeA),
        Math.sqrt(1 - safeA)
    );

    return earthRadius * c;
}

// GPS coordinate validation
function isValidCoordinate(latitude, longitude) {
    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}

// 05. GPS Movement Analytics
async function getMovementAnalytics(filters = {}) {
    const result = await queryReport(`
        SELECT
            e.id AS elephant_id,
            e.name AS elephant_name,
            el.id AS location_id,
            el.latitude,
            el.longitude,
            el.recorded_at

        FROM filtered_elephants e

        LEFT JOIN filtered_gps el
            ON e.id = el.elephant_id

        ORDER BY
            e.id,
            el.recorded_at ASC NULLS LAST,
            el.id ASC
    `, filters);

    const elephantMap = new Map();

    for (const row of result.rows) {
        if (!elephantMap.has(row.elephant_id)) {
            elephantMap.set(row.elephant_id, {
                elephant_id: row.elephant_id,
                elephant_name: row.elephant_name,
                gps_record_count: 0,
                valid_gps_points: 0,
                invalid_gps_points: 0,
                movement_segments: 0,
                total_distance_meters: 0,
                first_recorded_at: null,
                last_recorded_at: null,
                previousLocation: null,
            });
        }

        const elephant = elephantMap.get(
            row.elephant_id
        );

        if (row.location_id === null) {
            continue;
        }

        elephant.gps_record_count++;

        const latitude = Number(row.latitude);
        const longitude = Number(row.longitude);

        const validTimestamp =
            row.recorded_at !== null &&
            Number.isFinite(
                new Date(row.recorded_at).getTime()
            );

        if (
            row.latitude == null ||
            row.longitude == null ||
            String(row.latitude).trim() === "" ||
            String(row.longitude).trim() === "" ||
            !isValidCoordinate(latitude, longitude) ||
            !validTimestamp
        ) {
            elephant.invalid_gps_points++;
            elephant.previousLocation = null;
            continue;
        }

        elephant.valid_gps_points++;

        if (!elephant.first_recorded_at) {
            elephant.first_recorded_at =
                row.recorded_at;
        }

        elephant.last_recorded_at =
            row.recorded_at;

        if (elephant.previousLocation) {
            const distance = calculateDistanceMeters(
                elephant.previousLocation.latitude,
                elephant.previousLocation.longitude,
                latitude,
                longitude
            );

            elephant.total_distance_meters += distance;
            elephant.movement_segments++;
        }

        elephant.previousLocation = {
            latitude,
            longitude,
        };
    }

    const movementData = Array.from(
        elephantMap.values()
    ).map(({ previousLocation, ...elephant }) => ({
        ...elephant,

        total_distance_meters: Number(
            elephant.total_distance_meters.toFixed(2)
        ),

        total_distance_km: Number(
            (
                elephant.total_distance_meters / 1000
            ).toFixed(3)
        ),
    }));

    const totalDistanceMeters = Array.from(
        elephantMap.values()
    ).reduce(
        (sum, elephant) =>
            sum + elephant.total_distance_meters,
        0
    );

    return {
        total_elephants: movementData.length,

        total_gps_records: movementData.reduce(
            (sum, elephant) =>
                sum + elephant.gps_record_count,
            0
        ),

        total_distance_meters: Number(
            totalDistanceMeters.toFixed(2)
        ),

        total_distance_km: Number(
            (totalDistanceMeters / 1000).toFixed(3)
        ),

        elephants: movementData,

        distance_method: "haversine",
        distance_type: "estimated_recorded_movement",
    };
}

// 06. Risk Zone Analytics
async function getRiskZoneAnalytics(filters = {}) {
    const result = await queryReport(`
        SELECT
            rz.id AS risk_zone_id,
            rz.name AS zone_name,
            rz.risk_level,

            COUNT(a.id) AS total_alerts,

            COUNT(a.id) FILTER (
                WHERE a.status = 'Active'
            ) AS active_alerts,

            COUNT(a.id) FILTER (
                WHERE a.status = 'Resolved'
            ) AS resolved_alerts,

            COUNT(a.id) FILTER (
                WHERE a.alert_source = 'GPS_AUTO'
            ) AS gps_alerts,

            COUNT(DISTINCT a.elephant_id)
                FILTER (
                    WHERE a.alert_source = 'GPS_AUTO'
                ) AS detected_elephants,

            MAX(a.created_at) AS latest_alert_at

        FROM public.risk_zones rz

        LEFT JOIN filtered_alerts a
            ON rz.id = a.risk_zone_id

        GROUP BY
            rz.id,
            rz.name,
            rz.risk_level

        ORDER BY
            total_alerts DESC,
            rz.id
    `, filters);

    const riskZones = result.rows.map((row) => ({
        ...row,

        total_alerts: Number(row.total_alerts),
        active_alerts: Number(row.active_alerts),
        resolved_alerts: Number(row.resolved_alerts),
        gps_alerts: Number(row.gps_alerts),

        detected_elephants: Number(
            row.detected_elephants
        ),
    }));

    return {
        total_risk_zones: riskZones.length,

        zones_with_alerts: riskZones.filter(
            (zone) => zone.total_alerts > 0
        ).length,

        total_zone_alerts: riskZones.reduce(
            (sum, zone) => sum + zone.total_alerts,
            0
        ),

        risk_zones: riskZones,
    };
}

// Export all report functions
module.exports = {
    getOverview,
    getAlertAnalytics,
    getNotificationAnalytics,
    getElephantAnalytics,
    getMovementAnalytics,
    getRiskZoneAnalytics,
};