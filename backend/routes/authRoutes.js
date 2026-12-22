const express = require("express");

const { randomBytes } = require("node:crypto");

const { rateLimit } =
    require("express-rate-limit");

const pool = require("../config/db");

const {
    validateLoginInput,
    authenticateUser,
    toPublicUser,
} = require("../services/authService");

const {
    SESSION_MAX_AGE,
    clearSessionCookie,
} = require("../config/sessionConfig");

const {
    requireAuthTransport,
    requireTrustedOrigin,
    requireAuth,
    requireCsrfToken,
    destroySession,
} = require("../middleware/authMiddleware");

const router = express.Router();

// Do not cache authentication responses
router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.use(requireAuthTransport);

// Rate limit login attempts
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    limit: 10,

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        success: false,
        message:
            "Too many login attempts. Please try again later.",
    },
});

// Create a fresh session ID after login
function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => {
            if (error) {
                return reject(error);
            }

            resolve();
        });
    });
}

// Persist session before sending the response
function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => {
            if (error) {
                return reject(error);
            }

            resolve();
        });
    });
}

// POST /api/auth/login
router.post(
    "/login",

    requireTrustedOrigin,

    loginLimiter,

    async (req, res) => {
        let sessionRegenerated = false;

        try {
            if (!req.is("application/json")) {
                return res.status(415).json({
                    success: false,
                    message: "JSON request required.",
                });
            }

            const validation =
                validateLoginInput(req.body);

            if (!validation.valid) {
                return res.status(400).json({
                    success: false,
                    message: validation.message,
                });
            }

            const user = await authenticateUser(
                validation.email,
                validation.password
            );

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid email or password.",
                });
            }

            if (!req.session) {
                return res.status(503).json({
                    success: false,
                    message: "Session service unavailable.",
                });
            }

            // Prevent session fixation
            await regenerateSession(req);

            sessionRegenerated = true;

            req.session.userId = user.id;

            req.session.authVersion = user.session_version;

            req.session.csrfToken = randomBytes(32).toString("hex");

            req.session.expiresAt = Date.now() + SESSION_MAX_AGE;

            await saveSession(req);

            // Confirm account is still active,
            // then update the last login timestamp.
            const updatedUser = await pool.query(
                `
                UPDATE public.users

                SET last_login_at = NOW(),
                    updated_at = NOW()

                WHERE id = $1
                AND is_active = TRUE

                RETURNING
                    id,
                    full_name,
                    email,
                    role,
                    is_active,
                    last_login_at,
                    created_at
                `,
                [user.id]
            );

            if (updatedUser.rowCount === 0) {
                await destroySession(req);
                clearSessionCookie(res);

                return res.status(401).json({
                    success: false,
                    message: "Invalid email or password.",
                });
            }

            return res.status(200).json({
                success: true,

                message: "Login successful.",

                authenticated: true,

                session_created: true,

                user: toPublicUser(
                    updatedUser.rows[0]
                ),

                csrf_token:
                req.session.csrfToken,

                expires_at: new Date(
                    req.session.expiresAt
                ).toISOString(),
            });

        } catch (error) {
            if (sessionRegenerated) {
                try {
                    await destroySession(req);
                } catch {
                    // Do not automatically persist
                    // a failed login session.
                    req.session = null;
                }

                clearSessionCookie(res);
            }

            console.error(
                "Login error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to log in.",
            });
        }
    }
);

// GET /api/auth/me
router.get(
    "/me",

    requireAuth,

    (req, res) => {
        return res.status(200).json({
            success: true,

            authenticated: true,

            user: req.user,

            csrf_token:
            req.session.csrfToken,

            expires_at: new Date(
                req.session.expiresAt
            ).toISOString(),
        });
    }
);

// POST /api/auth/logout
router.post(
    "/logout",

    requireTrustedOrigin,

    requireAuth,

    requireCsrfToken,

    async (req, res) => {
        try {
            await destroySession(req);

            clearSessionCookie(res);

            return res.status(200).json({
                success: true,

                authenticated: false,

                message: "Logout successful.",
            });

        } catch (error) {
            console.error(
                "Logout error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to log out.",
            });
        }
    }
);

module.exports = router;