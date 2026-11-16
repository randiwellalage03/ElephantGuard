const express = require("express");
const pool = require("../config/db");
const calculateDistance = require("../utils/distance");

const router = express.Router();

// GET simulated early warnings based on stored GPS records
router.get("/", async (req, res) => {
  try {
    const elephantResult = await pool.query(`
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
        el.recorded_at DESC,
        el.id DESC
    `);

    const zoneResult = await pool.query(`
      SELECT
        id,
        name,
        risk_level,
        latitude,
        longitude,
        radius_meters
      FROM risk_zones
      WHERE latitude IS NOT NULL
        AND longitude IS NOT NULL
        AND radius_meters > 0
    `);

    const warnings = [];

    for (const elephant of elephantResult.rows) {
      const elephantLat = Number(elephant.latitude);
      const elephantLng = Number(elephant.longitude);

      if (
        !Number.isFinite(elephantLat) ||
        !Number.isFinite(elephantLng) ||
        elephantLat < -90 ||
        elephantLat > 90 ||
        elephantLng < -180 ||
        elephantLng > 180
      ) {
        continue;
      }

      for (const zone of zoneResult.rows) {
        const zoneLat = Number(zone.latitude);
        const zoneLng = Number(zone.longitude);
        const radius = Number(zone.radius_meters);

        if (
          !Number.isFinite(zoneLat) ||
          !Number.isFinite(zoneLng) ||
          !Number.isFinite(radius) ||
          zoneLat < -90 ||
          zoneLat > 90 ||
          zoneLng < -180 ||
          zoneLng > 180 ||
          radius <= 0
        ) {
          continue;
        }

        const distance = calculateDistance(
          elephantLat,
          elephantLng,
          zoneLat,
          zoneLng
        );

        if (distance <= radius) {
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
    }

    res.json({
      warning_count: warnings.length,
      warnings,
      data_source: "stored_demo_gps",
      live_monitoring: false,
    });
  } catch (error) {
    console.error("Early warning calculation error:", error);

    res.status(500).json({
      error: "Failed to calculate early warnings",
    });
  }
});
router.post("/sync", async (req, res) => {
  const client = await pool.connect().catch(() => null);

  if (!client) {
    return res.status(500).json({
      error: "Database connection failed",
    });
  }

  try {
    await client.query("BEGIN");

    // 1. Fetch latest GPS record for each elephant
    const elephantResult = await client.query(`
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
        el.recorded_at DESC,
        el.id DESC
    `);

    // 2. Fetch risk zones
    const zoneResult = await client.query(`
      SELECT
        id,
        name,
        risk_level,
        latitude,
        longitude,
        radius_meters
      FROM risk_zones
      WHERE latitude IS NOT NULL
        AND longitude IS NOT NULL
        AND radius_meters > 0
    `);

    let detectedCount = 0;
    let savedCount = 0;

    const savedAlerts = [];

    // 3. Check each elephant against each zone
    for (const elephant of elephantResult.rows) {
      const elephantLat = Number(elephant.latitude);
      const elephantLng = Number(elephant.longitude);

      if (
        !Number.isFinite(elephantLat) ||
        !Number.isFinite(elephantLng) ||
        elephantLat < -90 ||
        elephantLat > 90 ||
        elephantLng < -180 ||
        elephantLng > 180 ||
        !elephant.recorded_at
      ) {
        continue;
      }

      for (const zone of zoneResult.rows) {
        const zoneLat = Number(zone.latitude);
        const zoneLng = Number(zone.longitude);
        const radius = Number(zone.radius_meters);

        if (
          !Number.isFinite(zoneLat) ||
          !Number.isFinite(zoneLng) ||
          !Number.isFinite(radius) ||
          zoneLat < -90 ||
          zoneLat > 90 ||
          zoneLng < -180 ||
          zoneLng > 180 ||
          radius <= 0
        ) {
          continue;
        }

        // 4. Calculate distance in meters
        const distance = calculateDistance(
          elephantLat,
          elephantLng,
          zoneLat,
          zoneLng
        );

        if (distance > radius) {
          continue;
        }

        detectedCount++;

        const severity =
          ["High", "Medium", "Low"].find(
            (level) =>
              level.toLowerCase() ===
              String(zone.risk_level).toLowerCase()
          ) || "Medium";

        const message =
          `${elephant.elephant_name} detected inside ` +
          `${zone.name}. Distance: ${Math.round(distance)}m. ` +
          `Simulated GPS warning.`;

        // 5. Insert alert, skip duplicates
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
            elephant.elephant_id,
            zone.id,
            elephant.recorded_at,
            message,
            severity,
          ]
        );

        if (insertResult.rowCount > 0) {
          savedCount++;
          savedAlerts.push(insertResult.rows[0]);
        }
      }
    }

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Early warning sync completed",
      detected_count: detectedCount,
      saved_count: savedCount,
      duplicate_count: detectedCount - savedCount,
      saved_alerts: savedAlerts,
      simulated: true,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Early warning sync error:", error);

    res.status(500).json({
      error: "Failed to save early warnings",
    });
  } finally {
    client.release();
  }
});

module.exports = router;