const express = require("express");

const {
  calculateEarlyWarnings,
  syncEarlyWarnings,
} = require("../services/earlyWarningService");

const router = express.Router();

// GET simulated early warnings based on stored GPS records
router.get("/", async (req, res) => {
  try {
    const warnings = await calculateEarlyWarnings();

    res.json({
      warning_count: warnings.length,
      warnings,
      data_source: "stored_demo_gps",
      live_monitoring: false,
    });
  } catch (error) {
    console.error(
        "Early warning calculation error:",
        error
    );

    res.status(500).json({
      error: "Failed to calculate early warnings",
    });
  }
});

// POST manually generate and save GPS-based alerts
router.post("/sync", async (req, res) => {
  try {
    const result = await syncEarlyWarnings();

    res.json(result);
  } catch (error) {
    console.error(
        "Early warning sync error:",
        error
    );

    res.status(500).json({
      error: "Failed to save early warnings",
    });
  }
});

module.exports = router;