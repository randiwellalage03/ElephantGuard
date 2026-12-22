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

// Admin-only write operations
const adminWrite = [
    requireRoles("admin"),
    requireTrustedOrigin,
    requireCsrfToken,
];

// Admin and Viewer read access
router.use(requireRoles("admin", "viewer"));

// Reusable sighting response fields
const SIGHTING_COLUMNS = `
  s.id,
  s.elephant_id,
  e.name AS elephant_name,
  s.latitude,
  s.longitude,
  s.description,
  s.status,
  s.observed_at,
  s.reported_at::text AS reported_at,
  s.reported_by,
  reporter.full_name AS reporter_name,
  s.reviewed_by,
  reviewer.full_name AS reviewer_name,
  s.reviewed_at,
  s.updated_at
`;

// Reusable relationships
const SIGHTING_JOINS = `
  LEFT JOIN elephants e
    ON e.id = s.elephant_id

  LEFT JOIN users reporter
    ON reporter.id = s.reported_by

  LEFT JOIN users reviewer
    ON reviewer.id = s.reviewed_by
`;

// Validate positive integer ID
function parseId(value) {
    if (
        typeof value !== "number" &&
        typeof value !== "string"
    ) {
        return null;
    }

    const text = String(value);

    if (!/^[1-9]\d*$/.test(text)) {
        return null;
    }

    const id = Number(text);

    if (
        !Number.isInteger(id) ||
        id > 2147483647
    ) {
        return null;
    }

    return id;
}

// Convert coordinates safely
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

// Validate date and time
function parseObservationDate(value) {
    if (typeof value !== "string") {
        return null;
    }

    // Require canonical UTC ISO timestamp
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    if (date.toISOString() !== value) {
        return null;
    }

    // Observation cannot be in the future
    if (date.getTime() > Date.now()) {
        return null;
    }

    return date.toISOString();
}

// Validate sighting form data
function validateSighting(
    body,
    allowLegacyMissing = false
) {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        return {
            error: "Invalid sighting data.",
        };
    }

    let elephantId = null;

    // NULL means unidentified elephant
    if (
        body.elephant_id !== null &&
        body.elephant_id !== undefined &&
        body.elephant_id !== ""
    ) {
        elephantId = parseId(body.elephant_id);

        if (!elephantId) {
            return {
                error: "Invalid elephant ID.",
            };
        }
    }

    const latitude = parseNumber(body.latitude);
    const longitude = parseNumber(body.longitude);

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

    // Validate observation description
    if (
        body.description != null &&
        typeof body.description !== "string"
    ) {
        return {
            error: "Description must be text.",
        };
    }

    const description =
        typeof body.description === "string"
            ? body.description.trim()
            : "";

    if (
        description.length > 1000 ||
        (!allowLegacyMissing && !description)
    ) {
        return {
            error:
                "Description must contain 1 to 1000 characters.",
        };
    }

    // Validate actual observation time
    let observedAt = null;

    if (
        body.observed_at !== null &&
        body.observed_at !== undefined &&
        body.observed_at !== ""
    ) {
        observedAt = parseObservationDate(
            body.observed_at
        );

        if (!observedAt) {
            return {
                error:
                    "Invalid observation timestamp. Use a UTC ISO timestamp that is not in the future.",
            };
        }
    } else if (!allowLegacyMissing) {
        return {
            error: "Observation date and time are required.",
        };
    }

    return {
        values: [
            elephantId,
            latitude,
            longitude,
            description || null,
            observedAt,
        ],
    };
}

// Shared database error handler
function handleDatabaseError(res, error) {
    console.error(
        "Sighting operation failed:",
        error.code || error.name
    );

    if (error.code === "23503") {
        return res.status(400).json({
            success: false,
            error: "Referenced elephant or user does not exist.",
        });
    }

    if (
        ["23514", "23502", "22001"].includes(
            error.code
        )
    ) {
        return res.status(400).json({
            success: false,
            error: "Invalid sighting data.",
        });
    }

    return res.status(500).json({
        success: false,
        error: "Sighting operation failed.",
    });
}

// GET all sightings
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT ${SIGHTING_COLUMNS}
      FROM sightings s
      ${SIGHTING_JOINS}
      ORDER BY s.reported_at DESC, s.id DESC
    `);

        res.json(result.rows);

    } catch (error) {
        handleDatabaseError(res, error);
    }
});

// GET sightings summary
router.get("/summary", async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT
        COUNT(*) AS total_sightings,

        COUNT(*) FILTER (
          WHERE status = 'Pending'
        ) AS pending_sightings,

        COUNT(*) FILTER (
          WHERE status = 'Verified'
        ) AS verified_sightings,

        COUNT(*) FILTER (
          WHERE status = 'Dismissed'
        ) AS dismissed_sightings

      FROM sightings
    `);

        const data = result.rows[0];

        res.json({
            success: true,

            total_sightings:
                Number(data.total_sightings),

            pending_sightings:
                Number(data.pending_sightings),

            verified_sightings:
                Number(data.verified_sightings),

            dismissed_sightings:
                Number(data.dismissed_sightings),
        });

    } catch (error) {
        handleDatabaseError(res, error);
    }
});

// GET single sighting
router.get("/:id", async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({
                error: "Invalid sighting ID.",
            });
        }

        const result = await pool.query(
            `
      SELECT ${SIGHTING_COLUMNS}
      FROM sightings s
      ${SIGHTING_JOINS}
      WHERE s.id = $1
      `,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Sighting not found.",
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        handleDatabaseError(res, error);
    }
});

// CREATE new sighting
router.post("/", adminWrite, async (req, res) => {
    try {
        const validation = validateSighting(
            req.body
        );

        if (validation.error) {
            return res.status(400).json({
                success: false,
                error: validation.error,
            });
        }

        const result = await pool.query(
            `
      WITH changed AS (
        INSERT INTO sightings (
          elephant_id,
          latitude,
          longitude,
          description,
          observed_at,
          reported_by,
          status,
          reported_at
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          'Pending',
          CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Colombo'
        )
        RETURNING *
      )

      SELECT ${SIGHTING_COLUMNS}
      FROM changed s
      ${SIGHTING_JOINS}
      `,
            [...validation.values, req.user.id]
        );

        res.status(201).json({
            success: true,
            message: "Sighting reported successfully.",
            sighting: result.rows[0],
        });

    } catch (error) {
        handleDatabaseError(res, error);
    }
});

// UPDATE sighting details
router.put("/:id", adminWrite, async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({
                error: "Invalid sighting ID.",
            });
        }

        // Identify legacy sighting records
        const existingResult = await pool.query(
            `
      SELECT reported_by
      FROM sightings
      WHERE id = $1
      `,
            [id]
        );

        if (existingResult.rowCount === 0) {
            return res.status(404).json({
                error: "Sighting not found.",
            });
        }

        const isLegacy =
            existingResult.rows[0].reported_by === null;

        const validation = validateSighting(
            req.body,
            isLegacy
        );

        if (validation.error) {
            return res.status(400).json({
                success: false,
                error: validation.error,
            });
        }

        const result = await pool.query(
            `
      WITH changed AS (
        UPDATE sightings
        SET
          elephant_id = $1,
          latitude = $2,
          longitude = $3,
          description = $4,
          observed_at = $5,
          status = 'Pending',
          reviewed_by = NULL,
          reviewed_at = NULL,
          updated_at = NOW()
        WHERE id = $6
        RETURNING *
      )

      SELECT ${SIGHTING_COLUMNS}
      FROM changed s
      ${SIGHTING_JOINS}
      `,
            [...validation.values, id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Sighting not found.",
            });
        }

        res.json({
            success: true,
            message: "Sighting updated successfully.",
            sighting: result.rows[0],
        });

    } catch (error) {
        handleDatabaseError(res, error);
    }
});

// UPDATE sighting review status
router.patch(
    "/:id/status",
    adminWrite,
    async (req, res) => {
        try {
            const id = parseId(req.params.id);

            if (!id) {
                return res.status(400).json({
                    error: "Invalid sighting ID.",
                });
            }

            const status = req.body?.status;

            const allowedStatuses = [
                "Pending",
                "Verified",
                "Dismissed",
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    error:
                        "Status must be Pending, Verified or Dismissed.",
                });
            }

            const result = await pool.query(
                `
        WITH changed AS (
          UPDATE sightings
          SET
            status = $2::varchar,

            reviewed_by = CASE
              WHEN status = $2::varchar
                THEN reviewed_by
              WHEN $2::varchar = 'Pending'
                THEN NULL
              ELSE $3::integer
            END,

            reviewed_at = CASE
              WHEN status = $2::varchar
                THEN reviewed_at
              WHEN $2::varchar = 'Pending'
                THEN NULL
              ELSE NOW()
            END,

            updated_at = CASE
              WHEN status = $2::varchar
                THEN updated_at
              ELSE NOW()
            END

          WHERE id = $1
          RETURNING *
        )

        SELECT ${SIGHTING_COLUMNS}
        FROM changed s
        ${SIGHTING_JOINS}
        `,
                [id, status, req.user.id]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: "Sighting not found.",
                });
            }

            res.json({
                success: true,
                message: `Sighting status updated to ${status}.`,
                sighting: result.rows[0],
            });

        } catch (error) {
            handleDatabaseError(res, error);
        }
    }
);

module.exports = router;