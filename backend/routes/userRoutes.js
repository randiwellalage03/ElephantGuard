const express = require("express");
const pool = require("../config/db");

const {
    hashPassword,
    getPasswordValidationError,
} = require("../services/passwordService");

const {
    requireRoles,
} = require("../middleware/authorizationMiddleware");

const router = express.Router();

router.use(requireRoles("admin"));

const PUBLIC_FIELDS = `
  id,
  full_name,
  email,
  role,
  is_active,
  last_login_at,
  created_at,
  updated_at
`;

const VALID_ROLES = ["admin", "viewer"];


class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}


// Handle API errors
function handleError(res, error) {
    if (error instanceof ApiError) {
        return res.status(error.status).json({
            success: false,
            message: error.message,
        });
    }

    console.error(
        "User management error:",
        error.code || error.name
    );

    return res.status(500).json({
        success: false,
        message: "User management operation failed",
    });
}


// Transaction with administrator revalidation
async function withAdminTransaction(req, operation) {
    const client = await pool.connect();

    let releaseError;

    try {
        await client.query("BEGIN");

        await client.query(
            "SET LOCAL lock_timeout = '5s'"
        );

        // Serialize user account changes
        await client.query(`
      LOCK TABLE public.users
      IN SHARE ROW EXCLUSIVE MODE
    `);

        // Recheck the administrator inside the transaction
        const adminResult = await client.query(
            `
      SELECT id
      FROM public.users
      WHERE id = $1
        AND role = 'admin'
        AND is_active = TRUE
        AND session_version = $2
      `,
            [
                req.user.id,
                req.session.authVersion,
            ]
        );

        if (adminResult.rowCount === 0) {
            throw new ApiError(
                403,
                "Administrator permission required"
            );
        }

        const result = await operation(client);

        await client.query("COMMIT");

        return result;

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            releaseError = rollbackError;
        }

        throw error;

    } finally {
        client.release(releaseError);
    }
}


// GET /api/users
// Retrieve registered users
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT ${PUBLIC_FIELDS}
      FROM public.users
      ORDER BY created_at DESC, id DESC
    `);

        res.json({
            success: true,
            user_count: result.rows.length,
            users: result.rows,
        });

    } catch (error) {
        return handleError(res, error);
    }
});


// POST /api/users
// Create new user account
router.post("/", async (req, res) => {
    try {
        const {
            full_name,
            email,
            password,
            role = "viewer",
        } = req.body || {};

        if (
            typeof full_name !== "string" ||
            !full_name.trim() ||
            full_name.trim().length > 100
        ) {
            throw new ApiError(
                400,
                "Invalid full name"
            );
        }

        if (typeof email !== "string") {
            throw new ApiError(
                400,
                "Invalid email address"
            );
        }

        const normalizedEmail =
            email.trim().toLowerCase();

        if (
            normalizedEmail.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                normalizedEmail
            )
        ) {
            throw new ApiError(
                400,
                "Invalid email address"
            );
        }

        if (!VALID_ROLES.includes(role)) {
            throw new ApiError(
                400,
                "Invalid user role"
            );
        }

        if (typeof password !== "string") {
            throw new ApiError(
                400,
                "Password is required"
            );
        }

        const passwordError =
            getPasswordValidationError(password);

        if (passwordError) {
            throw new ApiError(400, passwordError);
        }

        const passwordHash = await hashPassword(
            password
        );

        const newUser = await withAdminTransaction(
            req,
            async (client) => {
                const result = await client.query(
                    `
          INSERT INTO public.users (
            full_name,
            email,
            password_hash,
            role,
            is_active
          )
          VALUES ($1, $2, $3, $4, TRUE)
          ON CONFLICT (email) DO NOTHING
          RETURNING ${PUBLIC_FIELDS}
          `,
                    [
                        full_name.trim(),
                        normalizedEmail,
                        passwordHash,
                        role,
                    ]
                );

                if (result.rowCount === 0) {
                    throw new ApiError(
                        409,
                        "A user with this email already exists"
                    );
                }

                return result.rows[0];
            }
        );

        res.status(201).json({
            success: true,
            message: "User created successfully",
            user: newUser,
        });

    } catch (error) {
        return handleError(res, error);
    }
});


// PATCH /api/users/:id/access
// Update user role and active status
router.patch("/:id/access", async (req, res) => {
    try {
        const userId = Number(req.params.id);

        if (
            !/^\d+$/.test(req.params.id) ||
            !Number.isInteger(userId) ||
            userId <= 0 ||
            userId > 2147483647
        ) {
            throw new ApiError(
                400,
                "Invalid user ID"
            );
        }

        const {
            role,
            is_active,
        } = req.body || {};

        if (!VALID_ROLES.includes(role)) {
            throw new ApiError(
                400,
                "Invalid user role"
            );
        }

        if (typeof is_active !== "boolean") {
            throw new ApiError(
                400,
                "Invalid account status"
            );
        }

        // Protect the currently logged-in administrator
        if (userId === req.user.id) {
            throw new ApiError(
                403,
                "You cannot change your own role or account status"
            );
        }

        const result = await withAdminTransaction(
            req,
            async (client) => {

                const existingResult = await client.query(
                    `
          SELECT ${PUBLIC_FIELDS}
          FROM public.users
          WHERE id = $1
          `,
                    [userId]
                );

                if (existingResult.rowCount === 0) {
                    throw new ApiError(
                        404,
                        "User not found"
                    );
                }

                const existingUser =
                    existingResult.rows[0];

                // No changes required
                if (
                    existingUser.role === role &&
                    existingUser.is_active === is_active
                ) {
                    return {
                        user: existingUser,
                        sessions_revoked: 0,
                    };
                }

                // Prevent removal of the last active admin
                if (
                    existingUser.role === "admin" &&
                    existingUser.is_active &&
                    (role !== "admin" || !is_active)
                ) {
                    const countResult = await client.query(`
            SELECT COUNT(*)::INTEGER AS count
            FROM public.users
            WHERE role = 'admin'
              AND is_active = TRUE
          `);

                    if (countResult.rows[0].count <= 1) {
                        throw new ApiError(
                            409,
                            "At least one active administrator must remain"
                        );
                    }
                }

                // Update access and invalidate old versions
                const updateResult = await client.query(
                    `
          UPDATE public.users
          SET
            role = $1,
            is_active = $2,
            session_version = session_version + 1,
            updated_at = NOW()
          WHERE id = $3
          RETURNING ${PUBLIC_FIELDS}
          `,
                    [
                        role,
                        is_active,
                        userId,
                    ]
                );

                // Remove previously stored sessions
                const sessionResult = await client.query(
                    `
          DELETE FROM public.auth_sessions
          WHERE sess->>'userId' = $1::TEXT
          `,
                    [String(userId)]
                );

                return {
                    user: updateResult.rows[0],
                    sessions_revoked: sessionResult.rowCount,
                };
            }
        );

        res.json({
            success: true,
            message: "User access updated successfully",
            ...result,
        });

    } catch (error) {
        return handleError(res, error);
    }
});

module.exports = router;