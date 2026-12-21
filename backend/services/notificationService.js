const pool = require("../config/db");

// Create a notification for an existing alert
async function createNotification(alertId, db = pool) {
    const normalizedAlertId = String(alertId);

    // Validate alert ID without losing BIGINT precision
    if (
        !/^[1-9]\d*$/.test(normalizedAlertId) ||
        (
            typeof alertId === "number" &&
            !Number.isSafeInteger(alertId)
        )
    ) {
        throw new Error("Invalid alert ID");
    }

    const query = `
        INSERT INTO public.notifications (
            alert_id
        )
        VALUES ($1)

        ON CONFLICT (alert_id)
        DO NOTHING

        RETURNING
            id,
            alert_id,
            is_read,
            read_at,
            created_at
    `;

    const result = await db.query(query, [
        normalizedAlertId
    ]);

    // Notification already exists
    if (result.rowCount === 0) {
        return {
            created: false,
            duplicate: true,
            notification: null
        };
    }

    // New notification successfully created
    return {
        created: true,
        duplicate: false,
        notification: result.rows[0]
    };
}

module.exports = {
    createNotification
};