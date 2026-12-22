const { timingSafeEqual } =
    require("node:crypto");

const pool = require("../config/db");

const {
    toPublicUser,
} = require("../services/authService");

const {
    FRONTEND_ORIGIN,
    IS_PRODUCTION,
    clearSessionCookie,
} = require("../config/sessionConfig");

// Restrict development authentication to localhost.
// Production authentication requires HTTPS.
function requireAuthTransport(req, res, next) {
    const localAddresses = [
        "127.0.0.1",
        "::1",
        "::ffff:127.0.0.1",
    ];

    if (
        (IS_PRODUCTION && !req.secure) ||
        (
            !IS_PRODUCTION &&
            !localAddresses.includes(
                req.socket.remoteAddress
            )
        )
    ) {
        return res.status(403).json({
            success: false,
            message: "Authentication transport not allowed.",
        });
    }

    next();
}

// Validate the origin of state-changing requests
function requireTrustedOrigin(req, res, next) {
    if (req.get("Origin") !== FRONTEND_ORIGIN) {
        return res.status(403).json({
            success: false,
            message: "Request origin not allowed.",
        });
    }

    next();
}

// Destroy a server-side session
function destroySession(req) {
    return new Promise((resolve, reject) => {
        if (!req.session) {
            return resolve();
        }

        req.session.destroy((error) => {
            if (error) {
                return reject(error);
            }

            resolve();
        });
    });
}

// Verify current authenticated user
async function requireAuth(req, res, next) {
    res.set("Cache-Control", "no-store");

    try {
        const userId = req.session?.userId;

        if (
            !Number.isInteger(userId) ||
            userId <= 0
        ) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        // Enforce the absolute session expiration
        if (
            !Number.isFinite(
                req.session.expiresAt
            ) ||
            Date.now() >= req.session.expiresAt
        ) {
            await destroySession(req);
            clearSessionCookie(res);

            return res.status(401).json({
                success: false,
                message: "Session expired.",
            });
        }

        // Read the latest account status and role
        const result = await pool.query(
            `
            SELECT
                id,
                full_name,
                email,
                role,
                is_active,
                last_login_at,
                created_at,
                session_version
            FROM public.users
            WHERE id = $1
            LIMIT 1
            `,
            [userId]
        );

        const user = result.rows[0];

        if (
            !user ||
            !user.is_active ||
            !Number.isInteger(req.session.authVersion) ||
            req.session.authVersion !== user.session_version
        ) {
            await destroySession(req);
            clearSessionCookie(res);

            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        req.user = toPublicUser(user);

        next();

    } catch (error) {
        console.error(
            "Session verification error:",
            error.code || error.name
        );

        return res.status(503).json({
            success: false,
            message: "Unable to verify session.",
        });
    }
}

// Verify session-bound CSRF token
function requireCsrfToken(req, res, next) {
    const received = req.get("X-CSRF-Token");
    const expected = req.session?.csrfToken;

    const validFormat = /^[a-f0-9]{64}$/i;

    if (
        typeof received !== "string" ||
        typeof expected !== "string" ||
        !validFormat.test(received) ||
        !validFormat.test(expected)
    ) {
        return res.status(403).json({
            success: false,
            message: "Invalid CSRF token.",
        });
    }

    const matches = timingSafeEqual(
        Buffer.from(received, "hex"),
        Buffer.from(expected, "hex")
    );

    if (!matches) {
        return res.status(403).json({
            success: false,
            message: "Invalid CSRF token.",
        });
    }

    next();
}

module.exports = {
    requireAuthTransport,
    requireTrustedOrigin,
    requireAuth,
    requireCsrfToken,
    destroySession,
};