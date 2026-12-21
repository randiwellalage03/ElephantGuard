const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// GET /api/notifications
// Retrieve latest notifications
router.get("/", async (req, res) => {
    try {
        const query = `
            SELECT
                n.id,
                n.alert_id,
                n.is_read,
                n.read_at,
                n.created_at,

                a.elephant_id,
                a.risk_zone_id,
                a.message,
                a.severity,
                a.status AS alert_status,
                a.alert_source,

                e.name AS elephant_name,
                rz.name AS zone_name

            FROM public.notifications n

            INNER JOIN public.alerts a
                ON n.alert_id = a.id

            LEFT JOIN public.elephants e
                ON a.elephant_id = e.id

            LEFT JOIN public.risk_zones rz
                ON a.risk_zone_id = rz.id

            ORDER BY
                n.created_at DESC,
                n.id DESC

            LIMIT 50
        `;

        const result = await pool.query(query);

        res.json({
            success: true,
            notification_count: result.rows.length,
            notifications: result.rows
        });

    } catch (error) {
        console.error(
            "Get notifications error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to retrieve notifications"
        });
    }
});

// GET /api/notifications/unread-count
// Retrieve total unread notification count
router.get("/unread-count", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT COUNT(*) AS unread_count
            FROM public.notifications
            WHERE is_read = FALSE
        `);

        res.json({
            success: true,
            unread_count: Number(
                result.rows[0].unread_count
            )
        });

    } catch (error) {
        console.error(
            "Get unread count error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to retrieve unread count"
        });
    }
});

// PATCH /api/notifications/read-all
// Mark all unread notifications as read
router.patch("/read-all", async (req, res) => {
    try {
        const result = await pool.query(`
            UPDATE public.notifications

            SET
                is_read = TRUE,
                read_at = CURRENT_TIMESTAMP

            WHERE is_read = FALSE
        `);

        res.json({
            success: true,
            message: "All notifications marked as read",
            updated_count: result.rowCount
        });

    } catch (error) {
        console.error(
            "Mark all notifications as read error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to update notifications"
        });
    }
});

// PATCH /api/notifications/:id/read
// Mark one notification as read
router.patch("/:id/read", async (req, res) => {
    try {
        const { id } = req.params;

        // Validate positive PostgreSQL BIGINT ID
        if (
            !/^[1-9]\d{0,18}$/.test(id) ||
            BigInt(id) > 9223372036854775807n
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID"
            });
        }

        const result = await pool.query(`
            UPDATE public.notifications

            SET
                is_read = TRUE,
                read_at = COALESCE(
                    read_at,
                    CURRENT_TIMESTAMP
                )

            WHERE id = $1

            RETURNING
                id,
                alert_id,
                is_read,
                read_at,
                created_at
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        res.json({
            success: true,
            message: "Notification marked as read",
            notification: result.rows[0]
        });

    } catch (error) {
        console.error(
            "Mark notification as read error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to update notification"
        });
    }
});

module.exports = router;