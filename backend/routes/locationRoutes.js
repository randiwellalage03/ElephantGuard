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

module.exports = router;