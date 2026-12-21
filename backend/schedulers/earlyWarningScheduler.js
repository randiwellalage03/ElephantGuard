const {
    syncEarlyWarnings,
} = require("../services/earlyWarningService");

// Run automatic sync every 60 seconds
const SYNC_INTERVAL = 60 * 1000;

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

// Start the automatic scheduler
function startEarlyWarningScheduler() {
    if (schedulerTimer !== null) {
        log("Scheduler already running.");
        return;
    }

    if (isStopping) {
        log("Cannot start scheduler during shutdown.");
        return;
    }

    log("Started. Interval: 60 seconds.");
    log("Mode: stored demo GPS data.");

    schedulerTimer = setInterval(
        runAutomaticSync,
        SYNC_INTERVAL
    );

    // Run the first sync immediately
    runAutomaticSync();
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