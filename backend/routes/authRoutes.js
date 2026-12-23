const express = require("express");

const { randomBytes } = require("node:crypto");

const { rateLimit } =
    require("express-rate-limit");

const pool = require("../config/db");

const {
    MIN_PASSWORD_LENGTH,
    MAX_PASSWORD_LENGTH,
    hashPassword,
    verifyPassword,
} = require("../services/passwordService");

const MIN_CHANGE_PASSWORD_LENGTH = Math.max(
    8,
    MIN_PASSWORD_LENGTH || 0
);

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

// Rate limit password change attempts
const passwordChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    limit: 5,

    keyGenerator: (req) => String(req.user.id),

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        success: false,
        message:
            "Too many password change attempts. Please try again later.",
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

// GET /api/auth/profile
router.get(
    "/profile",
    requireAuth,
    (req, res) => {
        return res.status(200).json({
            success: true,
            user: req.user,
        });
    }
);

// PATCH /api/auth/profile
router.patch(
    "/profile",

    requireTrustedOrigin,
    requireAuth,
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

            if (
                !body ||
                typeof body !== "object" ||
                Array.isArray(body)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid profile data.",
                });
            }

            // Only allow full name updates
            const allowedFields = ["full_name"];

            const invalidFields = Object.keys(body).some(
                (field) => !allowedFields.includes(field)
            );

            if (invalidFields) {
                return res.status(400).json({
                    success: false,
                    message: "Only full name can be updated.",
                });
            }

            if (typeof body.full_name !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Full name is required.",
                });
            }

            const fullName = body.full_name.trim();

            if (
                fullName.length < 2 ||
                fullName.length > 100
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Full name must contain 2 to 100 characters.",
                });
            }

            const result = await pool.query(
                `
                UPDATE public.users
                SET full_name = $1,
                    updated_at = NOW()
                WHERE id = $2
                    AND is_active = TRUE
                    AND session_version = $3
                RETURNING
                    id,
                    full_name,
                    email,
                    role,
                    is_active,
                    last_login_at,
                    created_at
                `,
                [
                    fullName,
                    req.user.id,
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
                message: "Profile updated successfully.",
                user: toPublicUser(result.rows[0]),
            });

        } catch (error) {
            console.error(
                "Profile update error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to update profile.",
            });
        }
    }
);

// POST /api/auth/change-password
router.post(
    "/change-password",

    requireTrustedOrigin,
    requireAuth,
    requireCsrfToken,
    passwordChangeLimiter,

    async (req, res) => {
        try {
            if (!req.is("application/json")) {
                return res.status(415).json({
                    success: false,
                    message: "JSON request required.",
                });
            }

            const {
                current_password,
                new_password,
                confirm_password,
            } = req.body || {};

            // Validate current password
            if (
                typeof current_password !== "string" ||
                current_password.length === 0 ||
                current_password.length >
                MAX_PASSWORD_LENGTH * 2 ||
                Array.from(current_password).length >
                MAX_PASSWORD_LENGTH
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Enter a valid current password.",
                });
            }

            // Validate new password
            if (
                typeof new_password !== "string" ||
                new_password.length >
                MAX_PASSWORD_LENGTH * 2 ||
                Array.from(new_password).length <
                MIN_CHANGE_PASSWORD_LENGTH ||
                Array.from(new_password).length >
                MAX_PASSWORD_LENGTH
            ) {
                return res.status(400).json({
                    success: false,
                    message:
                        `New password must contain ` +
                        `${MIN_CHANGE_PASSWORD_LENGTH} to ` +
                        `${MAX_PASSWORD_LENGTH} characters.`,
                });
            }

            // Confirm password
            if (new_password !== confirm_password) {
                return res.status(400).json({
                    success: false,
                    message: "New passwords do not match.",
                });
            }

            // Prevent reuse of current password
            if (current_password === new_password) {
                return res.status(400).json({
                    success: false,
                    message:
                        "New password must be different from current password.",
                });
            }

            // Retrieve authenticated user's password hash
            const result = await pool.query(
                `
                SELECT
                    id,
                    password_hash,
                    session_version
                FROM public.users
                WHERE id = $1
                    AND is_active = TRUE
                    AND session_version = $2
                LIMIT 1
                `,
                [
                    req.user.id,
                    req.session.authVersion,
                ]
            );

            const user = result.rows[0];

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message:
                        "Account or session is no longer valid.",
                });
            }

            // Verify current password
            const passwordMatches =
                await verifyPassword(
                    current_password,
                    user.password_hash
                );

            if (!passwordMatches) {
                return res.status(400).json({
                    success: false,
                    message: "Current password is incorrect.",
                });
            }

            // Hash new password
            const newPasswordHash =
                await hashPassword(new_password);

            // Update password and revoke existing sessions
            const updateResult = await pool.query(
                `
                UPDATE public.users
                SET
                    password_hash = $1,
                    session_version = session_version + 1,
                    updated_at = NOW()
                WHERE id = $2
                    AND is_active = TRUE
                    AND session_version = $3
                    AND password_hash = $4
                RETURNING id
                `,
                [
                    newPasswordHash,
                    user.id,
                    user.session_version,
                    user.password_hash,
                ]
            );

            if (updateResult.rowCount === 0) {
                return res.status(409).json({
                    success: false,
                    message:
                        "Account details changed. Please sign in again.",
                });
            }

            // Destroy current session
            try {
                await destroySession(req);

            } catch (sessionError) {
                req.session = null;

                console.error(
                    "Password change session cleanup error:",
                    sessionError.code || sessionError.name
                );
            }

            // Remove authentication cookie
            clearSessionCookie(res);

            return res.status(200).json({
                success: true,
                authenticated: false,
                reauthentication_required: true,
                message:
                    "Password changed successfully. Please sign in again.",
            });

        } catch (error) {
            console.error(
                "Change password error:",
                error.code || error.name
            );

            return res.status(500).json({
                success: false,
                message: "Unable to change password.",
            });
        }
    }
);

module.exports = router;