const pool = require("../config/db");

const {
    hashPassword,
    getPasswordValidationError,
} = require("../services/passwordService");

async function createViewer() {
    try {
        const { input, password } = await import(
            "@inquirer/prompts"
            );

        const fullName = (
            await input({
                message: "Enter viewer full name:",
            })
        ).trim();

        const email = (
            await input({
                message: "Enter viewer email:",
            })
        ).trim().toLowerCase();

        if (!fullName || fullName.length > 100) {
            throw new Error("Invalid full name");
        }

        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            throw new Error("Invalid email address");
        }

        const viewerPassword = await password({
            message: "Enter viewer password:",
            mask: "*",
        });

        const validationError =
            getPasswordValidationError(viewerPassword);

        if (validationError) {
            console.error(validationError);
            process.exitCode = 1;
            return;
        }

        const confirmPassword = await password({
            message: "Confirm viewer password:",
            mask: "*",
        });

        if (viewerPassword !== confirmPassword) {
            throw new Error("Passwords do not match");
        }

        const passwordHash = await hashPassword(
            viewerPassword
        );

        const result = await pool.query(
            `
      INSERT INTO public.users (
        full_name,
        email,
        password_hash,
        role,
        is_active
      )
      VALUES ($1, $2, $3, 'viewer', TRUE)
      ON CONFLICT (email) DO NOTHING
      RETURNING
        id,
        full_name,
        email,
        role,
        is_active
      `,
            [fullName, email, passwordHash]
        );

        if (result.rowCount === 0) {
            console.error(
                "A user with this email already exists"
            );

            process.exitCode = 1;
            return;
        }

        console.log("Viewer account created successfully");
        console.table(result.rows);
    } catch (error) {
        console.error(
            "Viewer creation failed:",
            error.code || error.message
        );

        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

createViewer();