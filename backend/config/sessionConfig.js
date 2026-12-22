const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);

const pool = require("./db");

const IS_PRODUCTION =
    process.env.NODE_ENV === "production";

const FRONTEND_ORIGIN =
    process.env.FRONTEND_ORIGIN ||
    "http://localhost:5173";

const SESSION_SECRET =
    process.env.SESSION_SECRET;

const SESSION_MAX_AGE =
    8 * 60 * 60 * 1000;

const SESSION_COOKIE_NAME = IS_PRODUCTION
    ? "__Host-elephantguard.sid"
    : "elephantguard.sid";

// Reject missing or weak configuration
if (
    !SESSION_SECRET ||
    !/^[a-f0-9]{64}$/i.test(SESSION_SECRET)
) {
    throw new Error(
        "SESSION_SECRET must be a generated 64-character hexadecimal secret."
    );
}

const cookieOptions = {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "strict",
    path: "/",
};

const sessionStore = new PgSession({
    pool,

    schemaName: "public",

    tableName: "auth_sessions",

    createTableIfMissing: false,

    ttl: SESSION_MAX_AGE / 1000,

    // Fixed expiration instead of extending
    // the session on every read request.
    disableTouch: true,

    pruneSessionInterval: 900,

    errorLog: (error) => {
        console.error(
            "[Session Store]",
            error?.code || error?.name || "Store error"
        );
    },
});

const sessionMiddleware = session({
    store: sessionStore,

    name: SESSION_COOKIE_NAME,

    secret: SESSION_SECRET,

    resave: false,

    saveUninitialized: false,

    rolling: false,

    cookie: {
        ...cookieOptions,
        maxAge: SESSION_MAX_AGE,
    },
});

function clearSessionCookie(res) {
    res.clearCookie(
        SESSION_COOKIE_NAME,
        cookieOptions
    );
}

module.exports = {
    IS_PRODUCTION,
    FRONTEND_ORIGIN,
    SESSION_MAX_AGE,
    SESSION_COOKIE_NAME,
    sessionStore,
    sessionMiddleware,
    clearSessionCookie,
};