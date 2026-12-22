const argon2 = require("argon2");

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

// Argon2id configuration
const HASH_OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    hashLength: 32,
};

// Validate new passwords
function getPasswordValidationError(password) {
    if (typeof password !== "string") {
        return "Password must be a string.";
    }

    if (password.length > MAX_PASSWORD_LENGTH * 2) {
        return `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`;
    }

    const length = Array.from(password).length;

    if (length < MIN_PASSWORD_LENGTH) {
        return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (length > MAX_PASSWORD_LENGTH) {
        return `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`;
    }

    if (!password.trim()) {
        return "Password cannot contain only whitespace.";
    }

    return null;
}

// Generate a secure password hash
async function hashPassword(password) {
    const validationError =
        getPasswordValidationError(password);

    if (validationError) {
        throw new Error(validationError);
    }

    return argon2.hash(
        password,
        HASH_OPTIONS
    );
}

// Verify an entered password against a stored hash
async function verifyPassword(
    password,
    passwordHash
) {
    if (
        typeof password !== "string" ||
        typeof passwordHash !== "string"
    ) {
        return false;
    }

    if (
        password.length > MAX_PASSWORD_LENGTH * 2 ||
        Array.from(password).length > MAX_PASSWORD_LENGTH
    ) {
        return false;
    }

    if (!passwordHash.startsWith("$argon2id$")) {
        return false;
    }

    return argon2.verify(
        passwordHash,
        password
    );
}

module.exports = {
    MIN_PASSWORD_LENGTH,
    MAX_PASSWORD_LENGTH,
    getPasswordValidationError,
    hashPassword,
    verifyPassword,
};