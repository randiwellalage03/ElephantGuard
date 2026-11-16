const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// GET all risk zones
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        risk_level,
        latitude,
        longitude,
        radius_meters,
        created_at
      FROM risk_zones
      ORDER BY id ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching risk zones:", error);

    res.status(500).json({
      error: "Failed to fetch risk zones",
    });
  }
});

module.exports = router;
