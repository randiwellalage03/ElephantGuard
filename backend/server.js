const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./config/db");
const elephantRoutes = require("./routes/elephantRoutes");
const locationRoutes = require("./routes/locationRoutes");
const riskZoneRoutes = require("./routes/riskZoneRoutes");
const earlyWarningRoutes = require("./routes/earlyWarningRoutes");
const alertRoutes = require("./routes/alertRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const reportRoutes = require("./routes/reportRoutes");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const sightingRoutes = require("./routes/sightingRoutes");
const settingsRoutes = require("./routes/settingsRoutes");

const {
  startEarlyWarningScheduler,
  stopEarlyWarningScheduler,
} = require("./schedulers/earlyWarningScheduler");

const {
  FRONTEND_ORIGIN,
  sessionStore,
  sessionMiddleware,
} = require("./config/sessionConfig");

const {
  requireAuthTransport,
  requireAuth,
} = require("./middleware/authMiddleware");

const {
  requireApiAuthorization,
} = require("./middleware/authorizationMiddleware");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true,
}));

app.use(express.json());
app.use(sessionMiddleware);
app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);
app.use(
    "/api",
    requireAuthTransport,
    requireAuth,
    requireApiAuthorization
);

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

app.use("/api/locations", locationRoutes);
app.use("/api/risk-zones", riskZoneRoutes);
app.use("/api/sightings", sightingRoutes);
app.use("/api/elephants", elephantRoutes);
app.use("/api/early-warnings", earlyWarningRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/users", userRoutes);

// Start server
const server = app.listen(PORT, () => {
  console.log(
      `ElephantGuard Backend running on port ${PORT}`
  );

  startEarlyWarningScheduler();
});

// Graceful shutdown state
let isShuttingDown = false;

// Graceful backend shutdown
async function gracefulShutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(
      `\n[Server] ${signal} received. Starting graceful shutdown...`
  );

  // Prevent shutdown from hanging indefinitely
  const shutdownTimeout = setTimeout(() => {
    console.error(
        "[Server] Shutdown timeout exceeded. Forcing exit."
    );

    process.exit(1);
  }, 15000);

  try {
    // Stop accepting new HTTP connections
    const closeServer = new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        console.log("[Server] HTTP server closed.");

        resolve();
      });
    });

    // Stop scheduler and wait for active operations
    await Promise.all([
      stopEarlyWarningScheduler(),
      closeServer,
    ]);

    // Close PostgreSQL connection pool
    await sessionStore.close();

    console.log("Session store closed.");

    await pool.end();

    console.log(
        "[Server] PostgreSQL connection pool closed."
    );

    console.log(
        "[Server] Graceful shutdown completed."
    );

    clearTimeout(shutdownTimeout);

    process.exit(0);
  } catch (error) {
    clearTimeout(shutdownTimeout);

    console.error(
        "[Server] Shutdown failed:",
        error.message
    );

    process.exit(1);
  }
}

// Handle shutdown signals
process.on("SIGINT", () => {
  gracefulShutdown("SIGINT");
});

process.on("SIGTERM", () => {
  gracefulShutdown("SIGTERM");
});