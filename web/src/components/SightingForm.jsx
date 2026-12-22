import { useEffect, useRef, useState } from "react";

import {
    Binoculars,
    Pencil,
    X,
    Save,
    AlertCircle,
    Info,
    RefreshCw,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import SightingLocationMap from "./SightingLocationMap";
import "./SightingForm.css";

const SIGHTINGS_API =
    "http://localhost:5000/api/sightings";

const ELEPHANTS_API =
    "http://localhost:5000/api/elephants";

// Convert timestamp to Sri Lanka datetime-local input
function toColomboInput(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const formatter = new Intl.DateTimeFormat(
        "en-GB",
        {
            timeZone: "Asia/Colombo",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        }
    );

    const parts = Object.fromEntries(
        formatter
            .formatToParts(date)
            .map(({ type, value }) => [type, value])
    );

    return (
        `${parts.year}-${parts.month}-${parts.day}` +
        `T${parts.hour}:${parts.minute}:${parts.second}`
    );
}

// Convert Sri Lanka local time to UTC
function toUtcTimestamp(value, originalValue) {
    if (!value) return null;

    const date = new Date(`${value}+05:30`);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    // Preserve original milliseconds when time is unchanged
    if (originalValue) {
        const original = new Date(originalValue);

        if (
            !Number.isNaN(original.getTime()) &&
            Math.floor(original.getTime() / 1000) ===
            Math.floor(date.getTime() / 1000)
        ) {
            return original.toISOString();
        }
    }

    return date.toISOString();
}

function SightingForm({
                          sighting,
                          onClose,
                          onSaved,
                      }) {
    const dialogRef = useRef(null);

    const isEditing = Boolean(sighting);

    const isLegacy =
        isEditing &&
        sighting.reported_by == null;

    const [form, setForm] = useState({
        elephant_id: String(
            sighting?.elephant_id ?? ""
        ),

        latitude: String(
            sighting?.latitude ?? ""
        ),

        longitude: String(
            sighting?.longitude ?? ""
        ),

        description:
            sighting?.description ?? "",

        observed_at: toColomboInput(
            sighting?.observed_at
        ),
    });

    const [elephants, setElephants] = useState([]);
    const [loadingElephants, setLoadingElephants] =
        useState(true);

    const [elephantError, setElephantError] =
        useState("");

    const [elephantRefreshKey, setElephantRefreshKey] =
        useState(0);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // Open modal dialog
    useEffect(() => {
        const dialog = dialogRef.current;

        if (dialog && !dialog.open) {
            dialog.showModal();
        }

        return () => {
            if (dialog?.open) {
                dialog.close();
            }
        };
    }, []);

    // Retrieve available elephants
    useEffect(() => {
        const controller = new AbortController();

        const fetchElephants = async () => {
            setLoadingElephants(true);
            setElephantError("");

            try {
                const response = await apiFetch(
                    ELEPHANTS_API,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.error ||
                        data.message ||
                        "Failed to load elephant records"
                    );
                }

                if (!Array.isArray(data)) {
                    throw new Error(
                        "Invalid elephant response"
                    );
                }

                if (!controller.signal.aborted) {
                    setElephants(data);
                }

            } catch (err) {
                if (!controller.signal.aborted) {
                    setElephantError(err.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingElephants(false);
                }
            }
        };

        fetchElephants();

        return () => controller.abort();

    }, [elephantRefreshKey]);

    // Handle input changes
    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));

        setError("");
    };

    const handleMapLocationChange = (
        latitude,
        longitude
    ) => {
        setForm((previous) => ({
            ...previous,
            latitude: String(latitude),
            longitude: String(longitude),
        }));

        setError("");
    };

    // Validate form
    const validateForm = () => {
        if (
            form.latitude.trim() === "" ||
            form.longitude.trim() === ""
        ) {
            return "Latitude and longitude are required.";
        }

        const latitude = Number(form.latitude);
        const longitude = Number(form.longitude);

        if (
            !Number.isFinite(latitude) ||
            latitude < -90 ||
            latitude > 90
        ) {
            return "Latitude must be between -90 and 90.";
        }

        if (
            !Number.isFinite(longitude) ||
            longitude < -180 ||
            longitude > 180
        ) {
            return "Longitude must be between -180 and 180.";
        }

        const description = form.description.trim();

        if (
            !isLegacy &&
            description.length === 0
        ) {
            return "Observation description is required.";
        }

        if (description.length > 1000) {
            return "Description cannot exceed 1000 characters.";
        }

        if (
            !isLegacy &&
            !form.observed_at
        ) {
            return "Observation date and time are required.";
        }

        if (form.observed_at) {
            const timestamp = toUtcTimestamp(
                form.observed_at,
                sighting?.observed_at
            );

            if (!timestamp) {
                return "Invalid observation date and time.";
            }

            if (
                new Date(timestamp).getTime() > Date.now()
            ) {
                return "Observation time cannot be in the future.";
            }
        }

        if (
            form.elephant_id !== "" &&
            !elephants.some(
                (elephant) =>
                    String(elephant.id) === form.elephant_id
            )
        ) {
            return "Please select a valid elephant.";
        }

        return "";
    };

    // Save new or updated sighting
    const handleSubmit = async (event) => {
        event.preventDefault();

        if (
            saving ||
            loadingElephants ||
            elephantError
        ) {
            return;
        }

        setError("");

        const validationError = validateForm();

        if (validationError) {
            setError(validationError);
            return;
        }

        setSaving(true);

        try {
            const payload = {
                elephant_id:
                    form.elephant_id === ""
                        ? null
                        : Number(form.elephant_id),

                latitude: Number(form.latitude),

                longitude: Number(form.longitude),

                description:
                    form.description.trim() || null,

                observed_at: toUtcTimestamp(
                    form.observed_at,
                    sighting?.observed_at
                ),
            };

            const url = isEditing
                ? `${SIGHTINGS_API}/${sighting.id}`
                : SIGHTINGS_API;

            const response = await apiFetch(url, {
                method: isEditing ? "PUT" : "POST",

                headers: {
                    "Content-Type": "application/json",
                },

                body: JSON.stringify(payload),
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Failed to save sighting"
                );
            }

            onSaved?.(
                data.sighting,
                data.message
            );

        } catch (err) {
            setError(err.message);

        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog
            ref={dialogRef}
            className="sg-form-dialog"
            aria-labelledby="sg-form-title"
            onCancel={(event) => {
                event.preventDefault();

                if (!saving) {
                    onClose();
                }
            }}
        >

            {/* Modal header */}
            <div className="sg-form-header">

                <div className="sg-form-heading">

                    <div className="sg-form-heading-icon">
                        {isEditing
                            ? <Pencil size={24} />
                            : <Binoculars size={24} />}
                    </div>

                    <div>
                        <h2 id="sg-form-title">
                            {isEditing
                                ? "Edit Sighting"
                                : "New Sighting"}
                        </h2>

                        <p>
                            Record elephant observation details.
                        </p>
                    </div>

                </div>

                <button
                    type="button"
                    className="sg-form-close"
                    aria-label="Close sighting form"
                    onClick={onClose}
                    disabled={saving}
                >
                    <X size={22} />
                </button>

            </div>

            <form
                className="sg-sighting-form"
                onSubmit={handleSubmit}
            >

                {/* Error notification */}
                {error && (
                    <div
                        className="sg-form-error"
                        role="alert"
                    >
                        <AlertCircle size={20} />
                        <span>{error}</span>
                    </div>
                )}

                {/* Legacy record information */}
                {isLegacy && (
                    <div className="sg-form-info">
                        <Info size={19} />

                        <span>
              This is a legacy sighting.
              Unknown observation details may remain
              empty.
            </span>
                    </div>
                )}

                {/* Review reset notification */}
                {isEditing &&
                    sighting.status !== "Pending" && (
                        <div className="sg-form-info">
                            <Info size={19} />

                            <span>
                Editing this sighting will return it
                to Pending review.
              </span>
                        </div>
                    )}

                <fieldset disabled={saving}>

                    {/* Elephant selection */}
                    <div className="sg-form-field">

                        <label htmlFor="sg-elephant-id">
                            Elephant Identification
                        </label>

                        <select
                            id="sg-elephant-id"
                            name="elephant_id"
                            value={form.elephant_id}
                            onChange={handleChange}
                            disabled={
                                loadingElephants ||
                                Boolean(elephantError)
                            }
                        >
                            <option value="">
                                Unidentified Elephant
                            </option>

                            {form.elephant_id !== "" &&
                                !elephants.some(
                                    (elephant) =>
                                        String(elephant.id) ===
                                        form.elephant_id
                                ) && (
                                    <option value={form.elephant_id}>
                                        {sighting?.elephant_name ||
                                            `Elephant #${form.elephant_id}`}
                                    </option>
                                )}

                            {elephants.map((elephant) => (
                                <option
                                    key={elephant.id}
                                    value={String(elephant.id)}
                                >
                                    {elephant.name} —{" "}
                                    {elephant.tracking_code}
                                </option>
                            ))}
                        </select>

                        {loadingElephants && (
                            <small>Loading elephant records...</small>
                        )}

                        {!loadingElephants && !elephantError && (
                            <small>
                                Leave unidentified if the elephant
                                is unknown.
                            </small>
                        )}

                        {elephantError && (
                            <div
                                className="sg-form-error"
                                role="alert"
                            >
                                <AlertCircle size={17} />

                                <div>
                                    <span>{elephantError}</span>

                                    <button
                                        type="button"
                                        className="sg-form-retry"
                                        onClick={() =>
                                            setElephantRefreshKey(
                                                (previous) => previous + 1
                                            )
                                        }
                                    >
                                        <RefreshCw size={14} />
                                        Retry
                                    </button>
                                </div>
                            </div>
                        )}

                    </div>

                    {/* Observation date and time */}
                    <div className="sg-form-field">

                        <label htmlFor="sg-observed-at">
                            Observation Date & Time
                            {!isLegacy && " *"}
                        </label>

                        <input
                            id="sg-observed-at"
                            name="observed_at"
                            type="datetime-local"
                            step={1}
                            value={form.observed_at}
                            max={toColomboInput(new Date())}
                            onChange={handleChange}
                            required={!isLegacy}
                        />

                        <small>
                            Enter the actual observation time
                            using Sri Lanka local time.
                        </small>

                    </div>

                    {/* Location coordinates */}
                    <div className="sg-form-coordinate-grid">

                        <div className="sg-form-field">

                            <label htmlFor="sg-latitude">
                                Latitude *
                            </label>

                            <input
                                id="sg-latitude"
                                name="latitude"
                                type="number"
                                step="any"
                                min={-90}
                                max={90}
                                value={form.latitude}
                                onChange={handleChange}
                                placeholder="e.g. 7.5000"
                                required
                            />

                            <small>Range: -90 to 90</small>
                        </div>

                        <div className="sg-form-field">

                            <label htmlFor="sg-longitude">
                                Longitude *
                            </label>

                            <input
                                id="sg-longitude"
                                name="longitude"
                                type="number"
                                step="any"
                                min={-180}
                                max={180}
                                value={form.longitude}
                                onChange={handleChange}
                                placeholder="e.g. 80.5000"
                                required
                            />

                            <small>Range: -180 to 180</small>
                        </div>

                    </div>

                    <SightingLocationMap
                        mode="select"
                        latitude={form.latitude}
                        longitude={form.longitude}
                        onLocationChange={handleMapLocationChange}
                        disabled={saving}
                    />

                    {/* Description */}
                    <div className="sg-form-field">

                        <label htmlFor="sg-description">
                            Observation Description
                            {!isLegacy && " *"}
                        </label>

                        <textarea
                            id="sg-description"
                            name="description"
                            value={form.description}
                            onChange={handleChange}
                            maxLength={1000}
                            rows={4}
                            placeholder="Describe the elephant observation..."
                            required={!isLegacy}
                        />

                        <small className="sg-character-count">
                            {form.description.length}/1000 characters
                        </small>

                    </div>

                    {/* Initial review status */}
                    <div className="sg-form-status">

            <span>
              Status after saving
            </span>

                        <strong>Pending Review</strong>

                    </div>

                </fieldset>

                {/* Modal footer */}
                <div className="sg-form-actions">

                    <button
                        type="button"
                        className="sg-form-cancel-btn"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        className="sg-form-save-btn"
                        disabled={
                            saving ||
                            loadingElephants ||
                            Boolean(elephantError)
                        }
                    >
                        <Save size={17} />

                        {saving
                            ? "Saving..."
                            : isEditing
                                ? "Save Changes"
                                : "Submit Sighting"}
                    </button>

                </div>

            </form>
        </dialog>
    );
}

export default SightingForm;