const express = require("express");
const pool = require("../config/db");

const {
    requireAuthTransport,
    requireTrustedOrigin,
    requireAuth,
    requireCsrfToken,
} = require("../middleware/authMiddleware");

const {
    requireRoles,
} = require("../middleware/authorizationMiddleware");

const router = express.Router();

// Allowed refresh intervals in seconds
const PREFERENCE_INTERVALS = [15, 30, 60, 120];

// Allowed scheduler intervals in seconds
const SCHEDULER_INTERVALS = [60, 120, 180, 300];

// Default user preferences
const DEFAULT_DASHBOARD_REFRESH = 30;
const DEFAULT_NOTIFICATION_REFRESH = 30;

// Protect all settings endpoints
router.use(
    requireAuthTransport,
    requireAuth,
    requireRoles("admin", "viewer")
);

// Validate JSON object
function isValidBody(body) {
    return (
        body !== null &&
        typeof body === "object" &&
        !Array.isArray(body)
    );
}

// GET /api/settings/preferences
router.get("/preferences", async (req, res) => {
    try {
        const result = await pool.query(
            `
            SELECT
                user_id,
                dashboard_refresh_seconds,
                notification_refresh_seconds,
                updated_at
            FROM public.user_preferences
            WHERE user_id = $1
            `,
            [req.user.id]
        );

        // Return defaults if user has no saved preferences
        const preferences = result.rows[0] || {
            user_id: req.user.id,
            dashboard_refresh_seconds:
            DEFAULT_DASHBOARD_REFRESH,
            notification_refresh_seconds:
            DEFAULT_NOTIFICATION_REFRESH,
            updated_at: null,
        };

        return res.status(200).json({
            success: true,
            preferences,
        });

    } catch (error) {
        console.error(
            "Get preferences error:",
            error.code || error.name
        );

        return res.status(500).json({
            success: false,
            message: "Unable to load user preferences.",
        });
    }
});

// PATCH /api/settings/preferences
router.patch(
    "/preferences",

    requireTrustedOrigin,
    requireCsrfToken,

    async (req, res) => {
        try {
            if (!req.is("application/json")) {
                return res.status(415).json({
                    success: false,
                    message: "JSON request required.",
                });
            }

            const body = req.body;

            if (!isValidBody(body)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid preferences data.",
                });
            }

            const allowedFields = [
                "dashboard_refresh_seconds",
                "notification_refresh_seconds",
            ];

            const fields = Object.keys(body);

            if (
                fields.length === 0 ||
                fields.some(
                    (field) => !allowedFields.includes(field)
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid preference fields.",
                });
            }

            // Validate supplied values
            for (const field of fields) {
                if (
                    !Number.isInteger(body[field]) ||
                    !PREFERENCE_INTERVALS.includes(body[field])
                ) {
                    return res.status(400).json({
                        success: false,
                        message:
                            `${field} must be 15, 30, 60 or 120.`,
                    });
                }
            }

            const dashboardRefresh =
                body.dashboard_refresh_seconds ?? null;

            const notificationRefresh =
                body.notification_refresh_seconds ?? null;

            // Insert preferences or update existing values
            const result = await pool.query(
                `
                WITH authorized_user AS (
                    SELECT id
                    FROM public.users
                    WHERE id = $1
                        AND is_active = TRUE
                        AND session_version = $4
                        AND role IN ('admin', 'viewer')
                    FOR SHARE
                )

                INSERT INTO public.user_preferences AS p (
                    user_id,
                    dashboard_refresh_seconds,
                    notification_refresh_seconds,
                    updated_at
                )
                SELECT
                    id,
                    COALESCE($2::integer, 30),
                    COALESCE($3::integer, 30),
                    NOW()
                FROM authorized_user

                ON CONFLICT (user_id)
                DO UPDATE SET
                    dashboard_refresh_seconds =
                        COALESCE(
                            $2::integer,
                            p.dashboard_refresh_seconds
                        ),

                    notification_refresh_seconds =
                        COALESCE(
                            $3::integer,
                            p.notification_refresh_seconds
                        ),

                    updated_at = NOW()

                RETURNING
                    user_id,
                    dashboard_refresh_seconds,
                    notification_refresh_seconds,
                    updated_at
                `,
                [
                    req.user.id,
                    dashboardRefresh,
                    notificationRefresh,
                    req.session.authVersion,
                ]
            );

            if (result.rowCount === 0) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Account or session is no longer valid.",
                });
            }

            return res.status(200).json({
                success: true,
                message: "Preferences updated successfully.",
                preferences: result.rows[0],
            });

        } catch (error) {
            console.error(
                "Update preferences error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to update preferences.",
            });
        }
    }
);

// GET /api/settings/system
router.get(
    "/system",

    requireRoles("admin"),

    async (req, res) => {
        try {
            const result = await pool.query(
                `
                SELECT
                    id,
                    gps_scheduler_interval_seconds,
                    updated_by,
                    updated_at
                FROM public.system_settings
                WHERE id = 1
                `
            );

            if (result.rowCount === 0) {
                return res.status(503).json({
                    success: false,
                    message: "System settings are unavailable.",
                });
            }

            return res.status(200).json({
                success: true,
                settings: result.rows[0],
            });

        } catch (error) {
            console.error(
                "Get system settings error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to load system settings.",
            });
        }
    }
);

// PATCH /api/settings/system
router.patch(
    "/system",

    requireRoles("admin"),
    requireTrustedOrigin,
    requireCsrfToken,

    async (req, res) => {
        try {
            if (!req.is("application/json")) {
                return res.status(415).json({
                    success: false,
                    message: "JSON request required.",
                });
            }

            const body = req.body;

            if (!isValidBody(body)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid system settings data.",
                });
            }

            const fields = Object.keys(body);

            if (
                fields.length !== 1 ||
                fields[0] !== "gps_scheduler_interval_seconds"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid system settings fields.",
                });
            }

            const interval =
                body.gps_scheduler_interval_seconds;

            if (
                !Number.isInteger(interval) ||
                !SCHEDULER_INTERVALS.includes(interval)
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Scheduler interval must be 60, 120, 180 or 300 seconds.",
                });
            }

            const result = await pool.query(
                `
                WITH authorized_admin AS (
                    SELECT id
                    FROM public.users
                    WHERE id = $2
                        AND is_active = TRUE
                        AND role = 'admin'
                        AND session_version = $3
                    FOR SHARE
                )

                UPDATE public.system_settings AS s
                SET
                    gps_scheduler_interval_seconds = $1,
                    updated_by = authorized_admin.id,
                    updated_at = NOW()

                FROM authorized_admin

                WHERE s.id = 1

                RETURNING
                    s.id,
                    s.gps_scheduler_interval_seconds,
                    s.updated_by,
                    s.updated_at
                `,
                [
                    interval,
                    req.user.id,
                    req.session.authVersion,
                ]
            );

            if (result.rowCount === 0) {
                return res.status(409).json({
                    success: false,
                    message:
                        "System settings or account state has changed.",
                });
            }

            return res.status(200).json({
                success: true,
                message:
                    "System settings saved. Restart the backend to apply the new scheduler interval.",
                settings: result.rows[0],
                restart_required: true,
            });

        } catch (error) {
            console.error(
                "Update system settings error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to update system settings.",
            });
        }
    }
);

module.exports = router;