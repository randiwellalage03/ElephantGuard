const {
    syncEarlyWarnings,
} = require("../services/earlyWarningService");

const DEFAULT_SYNC_INTERVAL_SECONDS = 60;

const VALID_SYNC_INTERVALS = [
    60,
    120,
    180,
    300,
];

let schedulerStarting = false;

const pool = require("../config/db");

let schedulerTimer = null;
let activeSync = null;
let isStopping = false;
let consecutiveFailures = 0;

// Scheduler log with timestamp
function log(message) {
    console.log(
        `[${new Date().toISOString()}] [GPS Scheduler] ${message}`
    );
}

// Scheduler error log with timestamp
function logError(message) {
    console.error(
        `[${new Date().toISOString()}] [GPS Scheduler] ${message}`
    );
}

// Format standard errors and AggregateError details
function formatError(error) {
    if (!error) {
        return "Unknown error";
    }

    const details = [];

    if (error.code) {
        details.push(String(error.code));
    }

    if (error.message) {
        details.push(error.message);
    }

    // Handle multiple underlying connection errors
    if (Array.isArray(error.errors)) {
        for (const innerError of error.errors) {
            const innerMessage =
                innerError?.message ||
                innerError?.code ||
                String(innerError);

            details.push(innerMessage);
        }
    }

    return (
        [...new Set(details)].join(" | ") ||
        String(error)
    );
}

// Execute one automatic sync
async function runAutomaticSync() {
    if (isStopping) {
        return;
    }

    // Prevent overlapping scheduled executions
    if (activeSync !== null) {
        log("Previous sync still running. Skipping.");
        return;
    }

    const startedAt = Date.now();

    activeSync = (async () => {
        try {
            log("Starting automatic sync...");

            const result = await syncEarlyWarnings();

            const duration = Date.now() - startedAt;

            // Report recovery after previous failures
            if (consecutiveFailures > 0) {
                log(
                    `Recovered after ${consecutiveFailures} failed sync(s).`
                );
            }

            consecutiveFailures = 0;

            log(
                `Sync completed | ` +
                `Detected: ${result.detected_count} | ` +
                `Saved: ${result.saved_count} | ` +
                `Duplicates: ${result.duplicate_count} | ` +
                `Duration: ${duration}ms`
            );
        } catch (error) {
            consecutiveFailures++;

            logError(`Sync failed: ${formatError(error)}`);

            logError(
                `Consecutive failures: ${consecutiveFailures}`
            );

            if (!isStopping) {
                log("Will retry on the next scheduled interval.");
            }
        }
    })();

    try {
        await activeSync;
    } finally {
        activeSync = null;
    }
}

// Load saved GPS scheduler configuration
async function loadSchedulerInterval() {
    try {
        const result = await pool.query(`
            SELECT gps_scheduler_interval_seconds
            FROM public.system_settings
            WHERE id = 1
        `);

        const interval = Number(
            result.rows[0]
                ?.gps_scheduler_interval_seconds
        );

        if (
            !VALID_SYNC_INTERVALS.includes(interval)
        ) {
            logError(
                "Invalid or missing scheduler configuration. " +
                "Using default 60-second interval."
            );

            return DEFAULT_SYNC_INTERVAL_SECONDS;
        }

        log(
            `Loaded scheduler interval from database: ` +
            `${interval} seconds.`
        );

        return interval;

    } catch (error) {
        logError(
            `Unable to load scheduler configuration: ` +
            `${formatError(error)}`
        );

        log(
            "Using default 60-second interval."
        );

        return DEFAULT_SYNC_INTERVAL_SECONDS;
    }
}

// Start automatic scheduler using saved interval
async function startEarlyWarningScheduler() {
    if (
        schedulerTimer !== null ||
        schedulerStarting
    ) {
        log("Scheduler already running or starting.");
        return;
    }

    if (isStopping) {
        log("Cannot start scheduler during shutdown.");
        return;
    }

    schedulerStarting = true;

    try {
        const intervalSeconds =
            await loadSchedulerInterval();

        // Prevent timer startup during shutdown
        if (isStopping) {
            return;
        }

        const intervalMs =
            intervalSeconds * 1000;

        schedulerTimer = setInterval(
            runAutomaticSync,
            intervalMs
        );

        log(
            `Started. Interval: ${intervalSeconds} seconds.`
        );

        log("Mode: stored demo GPS data.");

        // Run the first sync immediately
        runAutomaticSync();

    } finally {
        schedulerStarting = false;
    }
}

// Stop scheduler and wait for active sync
async function stopEarlyWarningScheduler() {
    isStopping = true;

    if (schedulerTimer !== null) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;

        log("Scheduler timer stopped.");
    }

    if (activeSync !== null) {
        log("Waiting for active sync to complete...");

        await activeSync;
    }

    log("Scheduler stopped safely.");
}

module.exports = {
    startEarlyWarningScheduler,
    stopEarlyWarningScheduler,
};