const express = require("express");
const pool = require("../config/db");

const {
  requireTrustedOrigin,
  requireCsrfToken,
} = require("../middleware/authMiddleware");

const {
  requireRoles,
} = require("../middleware/authorizationMiddleware");

const router = express.Router();

// Reusable risk zone columns
const ZONE_COLUMNS = `
  id,
  name,
  risk_level,
  latitude,
  longitude,
  radius_meters,
  is_active,
  created_at,
  updated_at
`;

// Admin-only write operations
const adminWrite = [
  requireRoles("admin"),
  requireTrustedOrigin,
  requireCsrfToken,
];

// Allow authenticated Admin and Viewer accounts
router.use(requireRoles("admin", "viewer"));

// Validate risk zone ID
function isValidId(id) {
  return (
      /^[1-9]\d*$/.test(id) &&
      Number(id) <= 2147483647
  );
}

// Convert numeric form values safely
function parseNumber(value) {
  if (
      typeof value !== "number" &&
      typeof value !== "string"
  ) {
    return NaN;
  }

  if (String(value).trim() === "") {
    return NaN;
  }

  return Number(value);
}

// Validate risk zone input
function validateRiskZone(body = {}) {
  const name =
      typeof body.name === "string"
          ? body.name.trim()
          : "";

  const riskLevel = body.risk_level;

  const latitude = parseNumber(body.latitude);
  const longitude = parseNumber(body.longitude);
  const radius = parseNumber(body.radius_meters);

  if (!name || name.length > 100) {
    return {
      error: "Zone name must contain 1 to 100 characters.",
    };
  }

  if (!["High", "Medium", "Low"].includes(riskLevel)) {
    return {
      error: "Risk level must be High, Medium or Low.",
    };
  }

  if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
  ) {
    return {
      error: "Latitude must be between -90 and 90.",
    };
  }

  if (
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
  ) {
    return {
      error: "Longitude must be between -180 and 180.",
    };
  }

  if (!Number.isFinite(radius) || radius <= 0) {
    return {
      error: "Radius must be greater than zero.",
    };
  }

  return {
    values: [
      name,
      riskLevel,
      latitude,
      longitude,
      radius,
    ],
  };
}

// Shared database error handler
function handleDatabaseError(res, error) {
  console.error(
      "Risk zone operation failed:",
      error
  );

  if (error.code === "23514" || error.code === "22001") {
    return res.status(400).json({
      success: false,
      error: "Invalid risk zone data.",
    });
  }

  return res.status(500).json({
    success: false,
    error: "Risk zone operation failed.",
  });
}

// GET all risk zones
router.get("/", async (req, res) => {
  try {
    const activeOnly = req.query.active_only;

    if (
        activeOnly !== undefined &&
        activeOnly !== "true" &&
        activeOnly !== "false"
    ) {
      return res.status(400).json({
        error: "active_only must be true or false.",
      });
    }

    const result = await pool.query(
        `
      SELECT ${ZONE_COLUMNS}
      FROM risk_zones
      WHERE ($1::boolean = FALSE OR is_active = TRUE)
      ORDER BY id ASC
      `,
        [activeOnly === "true"]
    );

    // Preserve existing array response format
    res.json(result.rows);

  } catch (error) {
    handleDatabaseError(res, error);
  }
});

// GET single risk zone
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        error: "Invalid risk zone ID.",
      });
    }

    const result = await pool.query(
        `
      SELECT ${ZONE_COLUMNS}
      FROM risk_zones
      WHERE id = $1
      `,
        [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Risk zone not found.",
      });
    }

    res.json(result.rows[0]);

  } catch (error) {
    handleDatabaseError(res, error);
  }
});

// CREATE risk zone
router.post("/", adminWrite, async (req, res) => {
  try {
    const validation = validateRiskZone(req.body ?? {});

    if (validation.error) {
      return res.status(400).json({
        success: false,
        error: validation.error,
      });
    }

    const result = await pool.query(
        `
      INSERT INTO risk_zones (
        name,
        risk_level,
        latitude,
        longitude,
        radius_meters
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${ZONE_COLUMNS}
      `,
        validation.values
    );

    res.status(201).json({
      success: true,
      message: "Risk zone created successfully.",
      zone: result.rows[0],
    });

  } catch (error) {
    handleDatabaseError(res, error);
  }
});

// UPDATE risk zone details
router.put("/:id", adminWrite, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        error: "Invalid risk zone ID.",
      });
    }

    const validation = validateRiskZone(req.body ?? {});

    if (validation.error) {
      return res.status(400).json({
        success: false,
        error: validation.error,
      });
    }

    const result = await pool.query(
        `
      UPDATE risk_zones
      SET
        name = $1,
        risk_level = $2,
        latitude = $3,
        longitude = $4,
        radius_meters = $5,
        updated_at = NOW()
      WHERE id = $6
      RETURNING ${ZONE_COLUMNS}
      `,
        [...validation.values, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Risk zone not found.",
      });
    }

    res.json({
      success: true,
      message: "Risk zone updated successfully.",
      zone: result.rows[0],
    });

  } catch (error) {
    handleDatabaseError(res, error);
  }
});

// ACTIVATE or DEACTIVATE risk zone
router.patch(
    "/:id/status",
    adminWrite,
    async (req, res) => {
      try {
        const { id } = req.params;
        const isActive = req.body?.is_active;

        if (!isValidId(id)) {
          return res.status(400).json({
            error: "Invalid risk zone ID.",
          });
        }

        if (typeof isActive !== "boolean") {
          return res.status(400).json({
            error: "is_active must be true or false.",
          });
        }

        const result = await pool.query(
            `
        UPDATE risk_zones
        SET
          is_active = $1,
          updated_at = NOW()
        WHERE id = $2
        RETURNING ${ZONE_COLUMNS}
        `,
            [isActive, id]
        );

        if (result.rowCount === 0) {
          return res.status(404).json({
            error: "Risk zone not found.",
          });
        }

        res.json({
          success: true,
          message: isActive
              ? "Risk zone activated successfully."
              : "Risk zone deactivated successfully.",
          zone: result.rows[0],
        });

      } catch (error) {
        handleDatabaseError(res, error);
      }
    }
);

module.exports = router;