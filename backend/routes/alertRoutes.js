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

router.patch("/:id/status", async (req, res) => {
  try {
    const alertId = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isSafeInteger(alertId) || alertId <= 0) {
      return res.status(400).json({
        error: "Invalid alert ID",
      });
    }

    if (!["Active", "Resolved"].includes(status)) {
      return res.status(400).json({
        error: "Status must be Active or Resolved",
      });
    }

    const result = await pool.query(
      `
      UPDATE alerts
      SET status = $1
      WHERE id = $2
      RETURNING
        id,
        elephant_id,
        message,
        severity,
        status,
        alert_source,
        created_at
      `,
      [status, alertId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Alert not found",
      });
    }

    res.json({
      success: true,
      message: "Alert status updated successfully",
      alert: result.rows[0],
    });
  } catch (error) {
    console.error("Update alert status error:", error);

    res.status(500).json({
      error: "Failed to update alert status",
    });
  }
});

router.get("/summary", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)::int AS total_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Active'
        )::int AS active_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Active'
          AND severity = 'High'
        )::int AS high_risk_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Resolved'
        )::int AS resolved_alerts

      FROM alerts
    `);

    res.json({
      success: true,
      summary: result.rows[0],
    });
  } catch (error) {
    console.error("Alert summary error:", error);

    res.status(500).json({
      success: false,
      error: "Failed to fetch alert summary",
    });
  }
});

/*
 * GET /api/alerts/summary
 * Dashboard Alerts Overview statistics
 */
router.get("/summary", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)::int AS total_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Active'
        )::int AS active_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Active'
          AND severity = 'High'
        )::int AS high_risk_alerts,

        COUNT(*) FILTER (
          WHERE status = 'Resolved'
        )::int AS resolved_alerts

      FROM alerts
    `);

    res.json({
      success: true,
      summary: result.rows[0],
    });
  } catch (error) {
    console.error("Alert summary error:", error);

    res.status(500).json({
      success: false,
      error: "Failed to fetch alert summary",
    });
  }
});

module.exports = router;
