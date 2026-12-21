class ReportFilterError extends Error {
    constructor(message) {
        super(message);
        this.name = "ReportFilterError";
        this.statusCode = 400;
    }
}

// Validate YYYY-MM-DD calendar dates
function isValidDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000")
    ) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
}

// Validate optional report query parameters
function parseReportFilters(query = {}) {
    const startDate = query.start_date;
    const endDate = query.end_date;
    const elephantId = query.elephant_id;

    if (
        startDate !== undefined &&
        !isValidDate(startDate)
    ) {
        throw new ReportFilterError(
            "Invalid start_date. Use YYYY-MM-DD."
        );
    }

    if (
        endDate !== undefined &&
        !isValidDate(endDate)
    ) {
        throw new ReportFilterError(
            "Invalid end_date. Use YYYY-MM-DD."
        );
    }

    if (
        (startDate === undefined) !==
        (endDate === undefined)
    ) {
        throw new ReportFilterError(
            "Both start_date and end_date are required."
        );
    }

    if (
        startDate &&
        endDate &&
        startDate > endDate
    ) {
        throw new ReportFilterError(
            "Start date cannot be after end date."
        );
    }

    if (elephantId !== undefined) {
        if (
            typeof elephantId !== "string" ||
            !/^[1-9]\d{0,18}$/.test(elephantId) ||
            BigInt(elephantId) > 9223372036854775807n
        ) {
            throw new ReportFilterError(
                "Invalid elephant_id."
            );
        }
    }

    return {
        startDate: startDate ?? null,
        endDate: endDate ?? null,
        elephantId: elephantId ?? null,
    };
}

module.exports = {
    ReportFilterError,
    parseReportFilters,
};