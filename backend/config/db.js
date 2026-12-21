const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

// Handle unexpected errors from idle PostgreSQL clients
pool.on("error", (error) => {
  const timestamp = new Date().toISOString();

  const errorCode = error.code || "UNKNOWN_ERROR";
  const errorMessage =
      error.message || "Unexpected database connection error";

  console.error(
      `[${timestamp}] [PostgreSQL Pool] ` +
      `${errorCode}: ${errorMessage}`
  );

  console.log(
      `[${timestamp}] [PostgreSQL Pool] ` +
      "Backend remains running. Future database requests can retry."
  );
});

module.exports = pool;
