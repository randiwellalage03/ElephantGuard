const assert = require("node:assert/strict");

const {
    hashPassword,
    verifyPassword,
} = require("../services/passwordService");

async function testPasswordService() {
    // Test-only password, not an actual account credential
    const testPassword = "ElephantGuard-Test-Only-2026";

    const hash1 = await hashPassword(testPassword);
    const hash2 = await hashPassword(testPassword);

    assert.ok(hash1.startsWith("$argon2id$"));

    console.log("Argon2id hash format: PASS");

    assert.notEqual(hash1, testPassword);

    console.log("Plaintext password not stored: PASS");

    assert.equal(
        await verifyPassword(testPassword, hash1),
        true
    );

    console.log("Correct password verification: PASS");

    assert.equal(
        await verifyPassword("IncorrectPassword", hash1),
        false
    );

    console.log("Incorrect password rejection: PASS");

    assert.notEqual(hash1, hash2);

    console.log("Unique random salt verification: PASS");

    await assert.rejects(
        () => hashPassword("short")
    );

    console.log("Minimum password length validation: PASS");

    console.log("\nAll password service tests passed.");
}

testPasswordService().catch(() => {
    console.error("Password service test failed.");
    process.exitCode = 1;
});