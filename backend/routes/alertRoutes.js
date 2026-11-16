const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// GET all saved alerts
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        a.id,
        a.elephant_id,
        e.name AS elephant_name,
        a.risk_zone_id,
        rz.name AS zone_name,
        a.message,
        a.severity,
        a.status,
        a.alert_source,
        a.gps_recorded_at,
        a.created_at
      FROM alerts a
      LEFT JOIN elephants e
        ON a.elephant_id = e.id
      LEFT JOIN risk_zones rz
        ON a.risk_zone_id = rz.id
      ORDER BY a.created_at DESC, a.id DESC
    `);

    res.json({
      total_alerts: result.rows.length,
      alerts: result.rows,
    });
  } catch (error) {
    console.error("Error fetching alerts:", error);

    res.status(500).json({
      error: "Failed to fetch alerts",
    });
  }
});

module.exports = router;
