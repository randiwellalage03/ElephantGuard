const pool = require("../config/db");
const calculateDistance = require("../utils/distance");
const {
    createNotification
} = require("./notificationService");

// Validate GPS coordinates
function isValidCoordinates(latitude, longitude) {
    if (
        latitude == null ||
        longitude == null ||
        String(latitude).trim() === "" ||
        String(longitude).trim() === ""
    ) {
        return false;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
    );
}

// Normalize alert severity
function normalizeSeverity(riskLevel) {
    return (
        ["High", "Medium", "Low"].find(
            (level) =>
                level.toLowerCase() ===
                String(riskLevel).toLowerCase()
        ) || "Medium"
    );
}

// Calculate simulated GPS early warnings
async function calculateEarlyWarnings(db = pool) {
    // Fetch latest GPS record for each elephant
    const elephantResult = await db.query(`
    SELECT DISTINCT ON (e.id)
      e.id AS elephant_id,
      e.name AS elephant_name,
      el.latitude,
      el.longitude,
      el.recorded_at
    FROM elephants e
    JOIN elephant_locations el
      ON e.id = el.elephant_id
    ORDER BY
      e.id,
      el.recorded_at DESC NULLS LAST,
      el.id DESC
  `);

    // Fetch valid risk zones
    const zoneResult = await db.query(`
        SELECT
            id,
            name,
            risk_level,
            latitude,
            longitude,
            radius_meters
        FROM risk_zones
        WHERE is_active = TRUE
          AND latitude IS NOT NULL
          AND longitude IS NOT NULL
          AND radius_meters > 0
    `);

    const warnings = [];

    for (const elephant of elephantResult.rows) {
        if (
            !isValidCoordinates(
                elephant.latitude,
                elephant.longitude
            ) ||
            !elephant.recorded_at
        ) {
            continue;
        }

        const elephantLat = Number(elephant.latitude);
        const elephantLng = Number(elephant.longitude);

        for (const zone of zoneResult.rows) {
            const radius = Number(zone.radius_meters);

            if (
                !isValidCoordinates(
                    zone.latitude,
                    zone.longitude
                ) ||
                !Number.isFinite(radius) ||
                radius <= 0
            ) {
                continue;
            }

            const zoneLat = Number(zone.latitude);
            const zoneLng = Number(zone.longitude);

            const distance = calculateDistance(
                elephantLat,
                elephantLng,
                zoneLat,
                zoneLng
            );

            if (
                !Number.isFinite(distance) ||
                distance > radius
            ) {
                continue;
            }

            warnings.push({
                elephant_id: elephant.elephant_id,
                elephant_name: elephant.elephant_name,
                zone_id: zone.id,
                zone_name: zone.name,
                risk_level: zone.risk_level,
                distance_meters: Math.round(distance),
                radius_meters: radius,
                recorded_at: elephant.recorded_at,
                status: "INSIDE_RISK_ZONE",
                simulated: true,
            });
        }
    }

    return warnings;
}

// Generate and save GPS-based alerts
async function syncEarlyWarnings() {
    const client = await pool.connect();

    let releaseError;

    try {
        await client.query("BEGIN");

        const warnings = await calculateEarlyWarnings(client);

        let savedCount = 0;
        const savedAlerts = [];

        for (const warning of warnings) {
            const severity = normalizeSeverity(
                warning.risk_level
            );

            const message =
                `${warning.elephant_name} detected inside ` +
                `${warning.zone_name}. ` +
                `Distance: ${warning.distance_meters}m. ` +
                `Simulated GPS warning.`;

            // Insert alert and skip duplicates
            const insertResult = await client.query(
                `
        INSERT INTO alerts (
          elephant_id,
          risk_zone_id,
          gps_recorded_at,
          message,
          severity,
          status,
          alert_source
        )
        VALUES ($1, $2, $3, $4, $5, 'Active', 'GPS_AUTO')
        ON CONFLICT (
          elephant_id,
          risk_zone_id,
          gps_recorded_at
        )
        WHERE alert_source = 'GPS_AUTO'
          AND elephant_id IS NOT NULL
          AND risk_zone_id IS NOT NULL
          AND gps_recorded_at IS NOT NULL
        DO NOTHING
        RETURNING
          id,
          elephant_id,
          risk_zone_id,
          message,
          severity,
          status,
          created_at
        `,
                [
                    warning.elephant_id,
                    warning.zone_id,
                    warning.recorded_at,
                    message,
                    severity,
                ]
            );

            if (insertResult.rowCount > 0) {
                const savedAlert = insertResult.rows[0];

                await createNotification(
                    savedAlert.id,
                    client
                );

                savedCount++;
                savedAlerts.push(savedAlert);
            }
        }

        await client.query("COMMIT");

        return {
            success: true,
            message: "Early warning sync completed",
            detected_count: warnings.length,
            saved_count: savedCount,
            duplicate_count: warnings.length - savedCount,
            saved_alerts: savedAlerts,
            simulated: true,
        };
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            releaseError = rollbackError;

            console.error(
                "Early warning rollback error:",
                rollbackError.message
            );
        }

        throw error;
    } finally {
        client.release(releaseError);
    }
}

module.exports = {
    calculateEarlyWarnings,
    syncEarlyWarnings,
};