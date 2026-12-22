const pool = require("../config/db");
const { randomBytes } = require("node:crypto");

const {
    MAX_PASSWORD_LENGTH,
    hashPassword,
    verifyPassword,
} = require("./passwordService");

// Reusable public user response
function toPublicUser(user) {
    return {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        is_active: user.is_active,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
    };
}

// Validate login request
function validateLoginInput(body) {
    if (
        !body ||
        typeof body.email !== "string" ||
        typeof body.password !== "string"
    ) {
        return {
            valid: false,
            message: "Email and password are required.",
        };
    }

    const email = body.email.trim().toLowerCase();
    const password = body.password;

    if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        return {
            valid: false,
            message: "Enter a valid email address.",
        };
    }

    if (
        password.length === 0 ||
        password.length > MAX_PASSWORD_LENGTH * 2 ||
        Array.from(password).length > MAX_PASSWORD_LENGTH
    ) {
        return {
            valid: false,
            message: "Enter a valid password.",
        };
    }

    return {
        valid: true,
        email,
        password,
    };
}

// Dummy hash for nonexistent accounts.
// This reduces timing differences during verification.
let dummyHashPromise;

function getDummyHash() {
    if (!dummyHashPromise) {
        const randomPassword =
            randomBytes(32).toString("hex");

        dummyHashPromise =
            hashPassword(randomPassword).catch(
                (error) => {
                    dummyHashPromise = undefined;
                    throw error;
                }
            );
    }

    return dummyHashPromise;
}

// Verify user credentials
async function authenticateUser(email, password) {
    const [result, dummyHash] = await Promise.all([
        pool.query(
            `
            SELECT
                id,
                full_name,
                email,
                password_hash,
                role,
                is_active,
                last_login_at,
                created_at,
                session_version

            FROM public.users

            WHERE email = $1

            LIMIT 1
            `,
            [email]
        ),

        getDummyHash(),
    ]);

    const user = result.rows[0];

    // Perform password verification even if the account
    // does not exist.
    const hashToVerify = user
        ? user.password_hash
        : dummyHash;

    const passwordMatches = await verifyPassword(
        password,
        hashToVerify
    );

    if (
        !user ||
        !passwordMatches ||
        user.is_active !== true
    ) {
        return null;
    }

    return {
        ...toPublicUser(user),
        session_version: user.session_version,
    };
}

module.exports = {
    validateLoginInput,
    authenticateUser,
    toPublicUser,
};