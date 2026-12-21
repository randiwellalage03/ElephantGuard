import { useState } from "react";

import {
    Download,
    FileSpreadsheet,
    FileText,
    LoaderCircle,
    AlertCircle,
} from "lucide-react";

import {
    exportReportCSV,
    exportReportPDF,
} from "../utils/reportExport";

import "./ReportExport.css";

function ReportExport({
                          reports,
                          filters = {},
                          elephantName,
                          lastUpdated,
                          disabled = false,
                      }) {
    const [exporting, setExporting] = useState("");
    const [error, setError] = useState("");

    const isDisabled =
        disabled ||
        !reports ||
        Boolean(exporting);

    async function handleExport(format) {
        if (isDisabled) return;

        setError("");
        setExporting(format);

        try {
            if (format === "csv") {
                exportReportCSV(
                    reports,
                    filters,
                    elephantName,
                    lastUpdated
                );
            }

            if (format === "pdf") {
                await exportReportPDF(
                    reports,
                    filters,
                    elephantName,
                    lastUpdated
                );
            }
        } catch (err) {
            console.error("Report export error:", err);

            setError(
                "Unable to export the report. Please try again."
            );
        } finally {
            setExporting("");
        }
    }

    return (
        <section className="report-export-section">
            <div className="report-export-main">

                <div className="report-export-heading">
                    <div className="report-export-icon">
                        <Download size={22} />
                    </div>

                    <div>
                        <h3>Export Reports</h3>

                        <p>
                            Download the currently displayed
                            report data.
                        </p>
                    </div>
                </div>

                <div className="report-export-actions">

                    <button
                        type="button"
                        className="report-export-csv"
                        disabled={isDisabled}
                        onClick={() => handleExport("csv")}
                    >
                        {exporting === "csv" ? (
                            <LoaderCircle
                                size={18}
                                className="report-export-spin"
                            />
                        ) : (
                            <FileSpreadsheet size={18} />
                        )}

                        {exporting === "csv"
                            ? "Exporting..."
                            : "Export CSV"}
                    </button>

                    <button
                        type="button"
                        className="report-export-pdf"
                        disabled={isDisabled}
                        onClick={() => handleExport("pdf")}
                    >
                        {exporting === "pdf" ? (
                            <LoaderCircle
                                size={18}
                                className="report-export-spin"
                            />
                        ) : (
                            <FileText size={18} />
                        )}

                        {exporting === "pdf"
                            ? "Generating..."
                            : "Export PDF"}
                    </button>

                </div>
            </div>

            {disabled && (
                <p className="report-export-note">
                    Load the reports successfully before exporting.
                </p>
            )}

            {error && (
                <div
                    className="report-export-error"
                    role="alert"
                >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}
        </section>
    );
}

export default ReportExport;