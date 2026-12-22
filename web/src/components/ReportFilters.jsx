import { useEffect, useState } from "react";
import { Filter, RotateCcw } from "lucide-react";
import "./ReportFilters.css";
import { apiFetch } from "../services/apiClient";

const ELEPHANTS_API =
    "http://localhost:5000/api/elephants";

// Get calendar dates using Sri Lanka timezone
function colomboDate(offsetDays = 0) {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());

    const part = (type) =>
        Number(parts.find((p) => p.type === type).value);

    return new Date(
        Date.UTC(
            part("year"),
            part("month") - 1,
            part("day") + offsetDays
        )
    ).toISOString().slice(0, 10);
}

function ReportFilters({ loading, onApply }) {
    const [preset, setPreset] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [elephantId, setElephantId] = useState("");

    const [elephants, setElephants] = useState([]);
    const [elephantsLoading, setElephantsLoading] =
        useState(true);

    const [elephantsError, setElephantsError] =
        useState("");

    const [retryKey, setRetryKey] = useState(0);

    const [validationError, setValidationError] =
        useState("");

    // Load full elephant list independently
    useEffect(() => {
        const controller = new AbortController();

        async function fetchElephants() {
            setElephantsLoading(true);
            setElephantsError("");

            try {
                const response = await apiFetch(
                    "http://localhost:5000/api/elephants",
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        "Failed to load elephants"
                    );
                }

                const data = await response.json();

                if (!Array.isArray(data)) {
                    throw new Error(
                        "Invalid elephant list"
                    );
                }

                if (!controller.signal.aborted) {
                    setElephants(data);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setElephantsError(
                        "Could not load the elephant list."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setElephantsLoading(false);
                }
            }
        }

        fetchElephants();

        return () => controller.abort();
    }, [retryKey]);

    // Date range selection
    function changePreset(value) {
        setPreset(value);
        setValidationError("");

        if (value === "all") {
            setStartDate("");
            setEndDate("");
        } else if (value === "last7") {
            setStartDate(colomboDate(-6));
            setEndDate(colomboDate());
        } else if (value === "last30") {
            setStartDate(colomboDate(-29));
            setEndDate(colomboDate());
        }
    }

    // Apply selected filters
    function applyFilters(event) {
        event.preventDefault();
        setValidationError("");

        let from = startDate;
        let to = endDate;

        // Recalculate relative date ranges on Apply
        if (preset === "last7" || preset === "last30") {
            from = colomboDate(
                preset === "last7" ? -6 : -29
            );

            to = colomboDate();

            setStartDate(from);
            setEndDate(to);
        }

        const filters = {};

        if (preset !== "all") {
            if (!from || !to) {
                setValidationError(
                    "Please select both start and end dates."
                );
                return;
            }

            if (from > to) {
                setValidationError(
                    "Start date must not be after end date."
                );
                return;
            }

            filters.start_date = from;
            filters.end_date = to;
        }

        if (elephantId) {
            filters.elephant_id = elephantId;
        }

        onApply(filters);
    }

    // Reset all filters
    function resetFilters() {
        setPreset("all");
        setStartDate("");
        setEndDate("");
        setElephantId("");
        setValidationError("");

        onApply({});
    }

    return (
        <section
            className="reports-filters"
            aria-labelledby="reports-filter-title"
        >
            <div className="reports-filters-title">
                <Filter size={21} />

                <h2 id="reports-filter-title">
                    Report Filters
                </h2>
            </div>

            <form onSubmit={applyFilters} noValidate>
                <fieldset
                    className="reports-filters-fields"
                    disabled={loading}
                >
                    <div className="reports-filters-grid">

                        <label>
                            Date Range

                            <select
                                value={preset}
                                onChange={(e) =>
                                    changePreset(e.target.value)
                                }
                            >
                                <option value="all">
                                    All Time
                                </option>

                                <option value="last7">
                                    Last 7 Days
                                </option>

                                <option value="last30">
                                    Last 30 Days
                                </option>

                                <option value="custom">
                                    Custom Range
                                </option>
                            </select>
                        </label>

                        <label>
                            Start Date

                            <input
                                type="date"
                                value={startDate}
                                disabled={preset !== "custom"}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setValidationError("");
                                }}
                            />
                        </label>

                        <label>
                            End Date

                            <input
                                type="date"
                                value={endDate}
                                disabled={preset !== "custom"}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setValidationError("");
                                }}
                            />
                        </label>

                        <label>
                            Elephant

                            <select
                                value={elephantId}
                                disabled={
                                    elephantsLoading ||
                                    (
                                        Boolean(elephantsError) &&
                                        elephants.length === 0
                                    )
                                }
                                onChange={(e) =>
                                    setElephantId(e.target.value)
                                }
                            >
                                <option value="">
                                    All Elephants
                                </option>

                                {elephants.map((elephant) => (
                                    <option
                                        key={elephant.id}
                                        value={String(elephant.id)}
                                    >
                                        {elephant.name}

                                        {elephant.tracking_code
                                            ? ` (${elephant.tracking_code})`
                                            : ""}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>

                    {elephantsLoading && (
                        <p className="reports-filters-note">
                            Loading elephant list...
                        </p>
                    )}

                    {elephantsError && (
                        <div
                            className="reports-filters-feedback"
                            role="alert"
                        >
                            {elephantsError}

                            <button
                                type="button"
                                className="reports-filters-retry"
                                onClick={() =>
                                    setRetryKey((value) => value + 1)
                                }
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {validationError && (
                        <p
                            className="reports-filters-feedback"
                            role="alert"
                        >
                            {validationError}
                        </p>
                    )}

                    <div className="reports-filters-bottom">
                        <p className="reports-filters-note">
                            Dates use Sri Lanka time.
                            Start and end dates are inclusive.
                        </p>

                        <div className="reports-filters-actions">
                            <button
                                type="button"
                                className="reports-filters-reset"
                                onClick={resetFilters}
                            >
                                <RotateCcw size={16} />
                                Reset Filters
                            </button>

                            <button
                                type="submit"
                                className="reports-filters-apply"
                            >
                                <Filter size={16} />
                                Apply Filters
                            </button>
                        </div>
                    </div>
                </fieldset>
            </form>
        </section>
    );
}

export default ReportFilters;