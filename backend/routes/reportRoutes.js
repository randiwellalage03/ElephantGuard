const express = require("express");

const {
    getOverview,
    getAlertAnalytics,
    getNotificationAnalytics,
    getElephantAnalytics,
    getMovementAnalytics,
    getRiskZoneAnalytics,
} = require("../services/reportService");

const {
    ReportFilterError,
    parseReportFilters,
} = require("../services/reportFilters");

const router = express.Router();

// Shared report request handler
function reportHandler(reportFunction, reportName) {
    return async (req, res) => {
        try {
            const filters = parseReportFilters(req.query);

            const data = await reportFunction(filters);

            res.json({
                success: true,
                report: reportName,
                data,

                filters: {
                    start_date: filters.startDate,
                    end_date: filters.endDate,
                    elephant_id: filters.elephantId,
                },

                generated_at: new Date().toISOString(),
                data_source: "stored_demo_data",
                simulated: true,
            });
        } catch (error) {
            if (error instanceof ReportFilterError) {
                return res.status(400).json({
                    success: false,
                    message: error.message,
                });
            }

            console.error(
                `Report generation error (${reportName}):`,
                error
            );

            res.status(500).json({
                success: false,
                message: "Failed to generate report",
            });
        }
    };
}

// Overall monitoring statistics
router.get(
    "/overview",
    reportHandler(getOverview, "overview")
);

// Elephant analytics
router.get(
    "/elephants",
    reportHandler(
        getElephantAnalytics,
        "elephants"
    )
);

// GPS movement analytics
router.get(
    "/movements",
    reportHandler(
        getMovementAnalytics,
        "movements"
    )
);

// Alert analytics
router.get(
    "/alerts",
    reportHandler(getAlertAnalytics, "alerts")
);

// Risk zone analytics
router.get(
    "/risk-zones",
    reportHandler(
        getRiskZoneAnalytics,
        "risk-zones"
    )
);

// Notification analytics
router.get(
    "/notifications",
    reportHandler(
        getNotificationAnalytics,
        "notifications"
    )
);

module.exports = router;