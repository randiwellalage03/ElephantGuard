const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// Get latest GPS location for each elephant
router.get("/latest", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT DISTINCT ON (el.elephant_id)
        el.id,
        el.elephant_id,
        e.name AS elephant_name,
        el.latitude,
        el.longitude,
        el.recorded_at
      FROM elephant_locations el
      JOIN elephants e ON e.id = el.elephant_id
      ORDER BY
        el.elephant_id,
        el.recorded_at DESC,
        el.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("GPS location error:", error);
    res.status(500).json({
      error: "Failed to fetch GPS locations",
    });
  }
});

// GET GPS location history for one elephant
router.get("/history/:elephantId", async (req, res) => {
  try {
    const elephantId = Number(req.params.elephantId);

    // Validate elephant ID
    if (
      !Number.isSafeInteger(elephantId) ||
      elephantId <= 0
    ) {
      return res.status(400).json({
        error: "Invalid elephant ID",
      });
    }

    // Check whether elephant exists
    const elephantResult = await pool.query(
      "SELECT id, name FROM elephants WHERE id = $1",
      [elephantId]
    );

    if (elephantResult.rows.length === 0) {
      return res.status(404).json({
        error: "Elephant not found",
      });
    }

    // Get GPS history in chronological order
    const historyResult = await pool.query(
      `SELECT
         id,
         elephant_id,
         latitude,
         longitude,
         recorded_at
       FROM elephant_locations
       WHERE elephant_id = $1
       ORDER BY recorded_at ASC, id ASC`,
      [elephantId]
    );

    res.json({
      elephant: elephantResult.rows[0],
      total_locations: historyResult.rows.length,
      locations: historyResult.rows,
    });

  } catch (error) {
    console.error("GPS history error:", error);

    res.status(500).json({
      error: "Failed to fetch GPS history",
    });
  }
});

module.exports = router;