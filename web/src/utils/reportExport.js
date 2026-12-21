function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString("en-GB", {
        timeZone: "Asia/Colombo",
    });
}

// Build a common report structure for CSV and PDF
function buildReportSections(
    reports,
    filters,
    elephantName,
    lastUpdated
) {
    const overview = reports.overview;
    const elephants = reports.elephants?.elephants ?? [];
    const movements = reports.movements;
    const alerts = reports.alerts;
    const riskZones = reports["risk-zones"]?.risk_zones ?? [];
    const notifications = reports.notifications;

    const sections = [
        {
            title: "Report Information",
            headers: ["Item", "Value"],
            rows: [
                ["System", "ElephantGuard"],

                [
                    "Date Range",
                    filters.start_date
                        ? `${filters.start_date} to ${filters.end_date}`
                        : "All Time",
                ],

                ["Elephant", elephantName || "All Elephants"],

                [
                    "Data Loaded At (Sri Lanka)",
                    formatDate(lastUpdated),
                ],

                [
                    "Exported At (Sri Lanka)",
                    formatDate(new Date()),
                ],

                [
                    "Data Source",
                    "Stored simulated monitoring data",
                ],
            ],
        },

        {
            title: "Overview",
            headers: ["Metric", "Value"],
            rows: [
                ["Total Elephants", overview.total_elephants],
                ["GPS Records", overview.total_gps_records],
                ["Configured Risk Zones", overview.total_risk_zones],
                ["Total Alerts", overview.total_alerts],
                ["Active Alerts", overview.active_alerts],
                ["Resolved Alerts", overview.resolved_alerts],
                [
                    "Active High Risk Alerts",
                    overview.active_high_risk_alerts,
                ],
                [
                    "Total Notifications",
                    overview.total_notifications,
                ],
                [
                    "Unread Notifications",
                    overview.unread_notifications,
                ],
                [
                    "Read Notifications",
                    overview.read_notifications,
                ],
            ],
        },

        {
            title: "Elephant Analytics",
            headers: [
                "Elephant",
                "ID",
                "GPS Records",
                "Total Alerts",
                "Active",
                "Resolved",
                "Last GPS Record",
            ],

            rows: elephants.map((elephant) => [
                elephant.elephant_name,
                elephant.elephant_id,
                elephant.gps_record_count,
                elephant.total_alerts,
                elephant.active_alerts,
                elephant.resolved_alerts,
                formatDate(elephant.last_recorded_at),
            ]),
        },

        {
            title: "GPS Movement Summary",
            headers: ["Metric", "Value"],
            rows: [
                ["Total GPS Records", movements.total_gps_records],
                ["Distance (m)", movements.total_distance_meters],
                ["Distance (km)", movements.total_distance_km],
                ["Method", "Haversine - estimated distance"],
            ],
        },

        {
            title: "GPS Movement Analytics",

            headers: [
                "Elephant",
                "GPS Records",
                "Valid Points",
                "Invalid Points",
                "Segments",
                "Distance (km)",
            ],

            rows: (movements.elephants ?? []).map(
                (elephant) => [
                    elephant.elephant_name,
                    elephant.gps_record_count,
                    elephant.valid_gps_points,
                    elephant.invalid_gps_points,
                    elephant.movement_segments,
                    elephant.total_distance_km,
                ]
            ),
        },

        {
            title: "Alert Summary",
            headers: ["Metric", "Value"],
            rows: [
                ["Total Alerts", alerts.total_alerts],
            ],
        },

        {
            title: "Alert Analytics - Status",
            headers: ["Status", "Count"],
            rows: (alerts.by_status ?? []).map(
                (item) => [item.label, item.count]
            ),
        },

        {
            title: "Alert Analytics - Severity",
            headers: ["Severity", "Count"],
            rows: (alerts.by_severity ?? []).map(
                (item) => [item.label, item.count]
            ),
        },

        {
            title: "Alert Analytics - Source",
            headers: ["Source", "Count"],
            rows: (alerts.by_source ?? []).map(
                (item) => [item.label, item.count]
            ),
        },

        {
            title: "Risk Zone Analytics",

            headers: [
                "Risk Zone",
                "Risk Level",
                "Total Alerts",
                "Active",
                "Resolved",
                "GPS Alerts",
                "Elephants Detected",
            ],

            rows: riskZones.map((zone) => [
                zone.zone_name,
                zone.risk_level,
                zone.total_alerts,
                zone.active_alerts,
                zone.resolved_alerts,
                zone.gps_alerts,
                zone.detected_elephants,
            ]),
        },

        {
            title: "Notification Analytics",
            headers: ["Metric", "Value"],

            rows: [
                [
                    "Total Notifications",
                    notifications.total_notifications,
                ],
                [
                    "Read Notifications",
                    notifications.read_notifications,
                ],
                [
                    "Unread Notifications",
                    notifications.unread_notifications,
                ],
                [
                    "Read Percentage (%)",
                    notifications.total_notifications > 0
                        ? notifications.read_percentage
                        : "",
                ],
            ],
        },
    ];

    return sections;
}

// Generate a meaningful export filename
function createFilename(filters, extension) {
    const dateRange = filters.start_date
        ? `${filters.start_date}_to_${filters.end_date}`
        : "all-time";

    const elephant = filters.elephant_id
        ? `elephant-${filters.elephant_id}`
        : "all-elephants";

    const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-");

    return `ElephantGuard_${dateRange}_${elephant}_${timestamp}.${extension}`;
}

// Escape CSV values and prevent spreadsheet formula injection
function escapeCsv(value) {
    let text = String(value ?? "");

    if (
        typeof value === "string" &&
        (
            /^[\s\uFEFF]*[=+\-@]/.test(text) ||
            /^[\t\r\n]/.test(text)
        )
    ) {
        text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

// Download a generated file
function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    try {
        link.click();
    } finally {
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
}

// CSV report export
export function exportReportCSV(
    reports,
    filters = {},
    elephantName = "All Elephants",
    lastUpdated = null
) {
    const sections = buildReportSections(
        reports,
        filters,
        elephantName,
        lastUpdated
    );

    const csvRows = [
        ["Report Section", "Item", "Metric", "Value"],
    ];

    for (const section of sections) {
        if (section.rows.length === 0) {
            csvRows.push([
                section.title,
                "No records available",
                "",
                "",
            ]);

            continue;
        }

        for (const row of section.rows) {
            for (let index = 1; index < section.headers.length; index++) {
                csvRows.push([
                    section.title,
                    row[0],
                    section.headers[index],
                    row[index],
                ]);
            }
        }
    }

    const csvContent = csvRows
        .map((row) =>
            row.map(escapeCsv).join(",")
        )
        .join("\r\n");

    const blob = new Blob(
        ["\uFEFF", csvContent],
        {
            type: "text/csv;charset=utf-8;",
        }
    );

    downloadBlob(
        blob,
        createFilename(filters, "csv")
    );
}

// PDF report export
export async function exportReportPDF(
    reports,
    filters = {},
    elephantName = "All Elephants",
    lastUpdated = null
) {
    const [
        { jsPDF },
        { autoTable },
    ] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
    ]);

    const sections = buildReportSections(
        reports,
        filters,
        elephantName,
        lastUpdated
    );

    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
    });

    doc.setProperties({
        title: "ElephantGuard Monitoring Report",
        subject: "Reports and Analytics",
        author: "ElephantGuard",
    });

    // Main title
    doc.setFontSize(22);
    doc.setTextColor(25, 100, 70);
    doc.text(
        "ElephantGuard",
        14,
        18
    );

    doc.setFontSize(13);
    doc.setTextColor(65, 85, 75);
    doc.text(
        "Elephant Monitoring Report & Analytics",
        14,
        26
    );

    let currentY = 33;

    // Render all report sections as PDF tables
    for (const section of sections) {
        const pageHeight = doc.internal.pageSize.getHeight();

        if (currentY > pageHeight - 38) {
            doc.addPage();
            currentY = 15;
        }

        const body = section.rows.length
            ? section.rows.map((row) =>
                row.map((value) => String(value ?? ""))
            )
            : [[
                {
                    content: "No records available",
                    colSpan: section.headers.length,
                },
            ]];

        autoTable(doc, {
            startY: currentY,

            head: [
                [
                    {
                        content: section.title,
                        colSpan: section.headers.length,
                    },
                ],
                section.headers,
            ],

            body,

            theme: "striped",

            margin: {
                top: 16,
                right: 14,
                bottom: 18,
                left: 14,
            },

            styles: {
                font: "helvetica",
                fontSize: 9,
                cellPadding: 2.5,
                overflow: "linebreak",
                textColor: [35, 55, 45],
            },

            headStyles: {
                fillColor: [35, 132, 87],
                textColor: [255, 255, 255],
                fontStyle: "bold",
            },

            alternateRowStyles: {
                fillColor: [239, 246, 241],
            },

            showHead: "everyPage",
            rowPageBreak: "avoid",
        });

        currentY =
            doc.lastAutoTable.finalY + 7;
    }

    // Add page numbers and footer
    const pageCount = doc.getNumberOfPages();

    for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page);

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        doc.setFontSize(8);
        doc.setTextColor(110, 125, 115);

        doc.text(
            "ElephantGuard | Stored simulated data - not live emergency warnings",
            14,
            pageHeight - 8
        );

        doc.text(
            `Page ${page} of ${pageCount}`,
            pageWidth - 14,
            pageHeight - 8,
            {
                align: "right",
            }
        );
    }

    // Open the browser download flow
    doc.save(
        createFilename(filters, "pdf")
    );
}