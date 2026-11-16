const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./config/db");
const elephantRoutes = require("./routes/elephantRoutes");
const locationRoutes = require("./routes/locationRoutes");
const riskZoneRoutes = require("./routes/riskZoneRoutes");
const earlyWarningRoutes = require("./routes/earlyWarningRoutes");
const alertRoutes = require("./routes/alertRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: "http://localhost:5173",
}));

app.use(express.json());

// Home
app.get("/", (req, res) => {
  res.json({
    message: "ElephantGuard Backend is running!",
  });
});

// Database health check
app.get("/api/health/db", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "connected",
      database: "PostgreSQL",
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      error: "Database connection failed",
    });
  }
});

// Dashboard statistics
app.get("/api/dashboard/stats", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM elephants) AS "totalElephants",
        (SELECT COUNT(*) FROM alerts
         WHERE status = 'Active') AS "activeAlerts",
        (SELECT COUNT(*) FROM risk_zones) AS "riskZones",
        (SELECT COUNT(*) FROM sightings) AS "totalReports"
    `);

    const data = result.rows[0];

    res.json({
      totalElephants: Number(data.totalElephants),
      activeAlerts: Number(data.activeAlerts),
      riskZones: Number(data.riskZones),
      totalReports: Number(data.totalReports),
    });
  } catch (error) {
    console.error("Dashboard error:", error.message);

    res.status(500).json({
      error: "Failed to load dashboard statistics",
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(
    `ElephantGuard Backend running on port ${PORT}`
  );
});

app.use("/api/locations", locationRoutes);
app.use("/api/risk-zones", riskZoneRoutes);
app.use("/api/elephants", elephantRoutes);
app.use("/api/early-warnings", earlyWarningRoutes);
app.use("/api/alerts", alertRoutes);