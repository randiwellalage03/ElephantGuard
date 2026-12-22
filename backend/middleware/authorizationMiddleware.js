const {
    requireTrustedOrigin,
    requireCsrfToken,
} = require("./authMiddleware");

const READ_ONLY_RESOURCES = new Set([
    "dashboard",
    "reports",
    "health",
]);

const READ_WRITE_RESOURCES = new Set([
    "elephants",
    "locations",
    "risk-zones",
    "early-warnings",
    "alerts",
    "notifications",
    "users",
    "sightings",
]);

const WRITE_METHODS = new Set([
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
]);

// Reusable role validation middleware
function requireRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Insufficient permissions",
            });
        }

        next();
    };
}

// Authorization policy for protected APIs
function requireApiAuthorization(req, res, next) {
    const resource = req.path
        .split("/")[1]
        ?.toLowerCase();

    const isReadOnly = READ_ONLY_RESOURCES.has(resource);
    const isReadWrite = READ_WRITE_RESOURCES.has(resource);

    // Deny resources without an explicit policy
    if (!isReadOnly && !isReadWrite) {
        return res.status(403).json({
            success: false,
            message: "Access denied",
        });
    }

    // Admin and viewer can read approved resources
    if (req.method === "GET" || req.method === "HEAD") {
        if (resource === "users") {
            return requireRoles("admin")(req, res, next);
        }

        return requireRoles("admin", "viewer")(
            req,
            res,
            next
        );
    }

    // Reject unsupported methods
    if (!isReadWrite || !WRITE_METHODS.has(req.method)) {
        return res.status(403).json({
            success: false,
            message: "Operation not permitted",
        });
    }

    // Only admins can perform write operations
    return requireRoles("admin")(req, res, () => {
        return requireTrustedOrigin(req, res, () => {
            return requireCsrfToken(req, res, next);
        });
    });
}

module.exports = {
    requireRoles,
    requireApiAuthorization,
};