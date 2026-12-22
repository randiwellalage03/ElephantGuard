const pool = require("../config/db");

const {
    getPasswordValidationError,
    hashPassword,
} = require("../services/passwordService");

function normalizeEmail(email) {
    return email.trim().toLowerCase();
}

function isValidEmail(email) {
    return (
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
}

async function createAdmin() {
    // Prevent additional initial admin creation
    const existingAdmin = await pool.query(`
        SELECT EXISTS (
            SELECT 1
            FROM public.users
            WHERE role = 'admin'
        ) AS admin_exists
    `);

    if (existingAdmin.rows[0].admin_exists) {
        console.log(
            "An admin account already exists."
        );

        console.log(
            "No new account was created."
        );

        return;
    }

    const { input, password } =
        await import("@inquirer/prompts");

    console.log(
        "\nElephantGuard - Initial Admin Setup\n"
    );

    const fullName = (
        await input({
            message: "Enter admin full name:",

            validate: (value) => {
                const name = value.trim();

                if (
                    !name ||
                    name.length > 100
                ) {
                    return "Enter a valid name up to 100 characters.";
                }

                return true;
            },
        })
    ).trim();

    const email = normalizeEmail(
        await input({
            message: "Enter admin email:",

            validate: (value) => {
                return isValidEmail(
                    normalizeEmail(value)
                ) || "Enter a valid email address.";
            },
        })
    );

    const adminPassword = await password({
        message: "Enter admin password:",
        mask: "*",

        validate: (value) =>
            getPasswordValidationError(value) || true,
    });

    await password({
        message: "Confirm admin password:",
        mask: "*",

        validate: (value) =>
            value === adminPassword ||
            "Passwords do not match.",
    });

    console.log(
        "\nGenerating password hash..."
    );

    const passwordHash =
        await hashPassword(adminPassword);

    const client = await pool.connect();

    let transactionStarted = false;
    let releaseError;

    try {
        await client.query("BEGIN");

        transactionStarted = true;

        // Prevent concurrent initial-admin creation
        await client.query(`
            LOCK TABLE public.users
            IN SHARE ROW EXCLUSIVE MODE
        `);

        const adminCheck = await client.query(`
            SELECT EXISTS (
                SELECT 1
                FROM public.users
                WHERE role = 'admin'
            ) AS admin_exists
        `);

        if (adminCheck.rows[0].admin_exists) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            console.log(
                "An admin account already exists."
            );

            return;
        }

        const result = await client.query(
            `
            INSERT INTO public.users (
                full_name,
                email,
                password_hash,
                role,
                is_active
            )
            VALUES ($1, $2, $3, 'admin', TRUE)

            RETURNING
                id,
                full_name,
                email,
                role,
                is_active,
                created_at
            `,
            [
                fullName,
                email,
                passwordHash,
            ]
        );

        await client.query("COMMIT");

        transactionStarted = false;

        const admin = result.rows[0];

        console.log(
            "\nAdmin account successfully created!"
        );

        console.table([
            {
                id: admin.id,
                name: admin.full_name,
                email: admin.email,
                role: admin.role,
                active: admin.is_active,
            },
        ]);

    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                releaseError = rollbackError;
            }
        }

        throw error;

    } finally {
        client.release(releaseError);
    }
}

async function main() {
    try {
        await createAdmin();

    } catch (error) {
        if (error.name === "ExitPromptError") {
            console.log(
                "\nAdmin setup cancelled."
            );

        } else if (error.code === "23505") {
            console.error(
                "An account with this email already exists."
            );

        } else {
            console.error(
                "Admin creation failed.",
                error.code || error.name
            );
        }

        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

main().catch(() => {
    console.error("Admin setup failed.");
    process.exitCode = 1;
});