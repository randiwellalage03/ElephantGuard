import { useEffect, useRef, useState } from "react";
import {
    MapPin,
    Pencil,
    X,
    Save,
    AlertCircle,
    CheckCircle,
    Info,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import RiskZoneMapSelector from "./RiskZoneMapSelector";
import "./RiskZoneForm.css";

const API_URL =
    "http://localhost:5000/api/risk-zones";

function RiskZoneForm({
                          zone,
                          writesEnabled = false,
                          onClose,
                          onSaved,
                      }) {
    const isEditing = Boolean(zone);

    const dialogRef = useRef(null);

    const [form, setForm] = useState({
        name: zone?.name ?? "",
        risk_level: zone?.risk_level ?? "Medium",
        latitude: String(zone?.latitude ?? ""),
        longitude: String(zone?.longitude ?? ""),
        radius_meters: String(zone?.radius_meters ?? ""),
    });

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    // Open the modal dialog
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

    // Update form values
    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));

        setError("");
        setNotice("");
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
        setNotice("");
    };

    // Validate form inputs
    const validateForm = () => {
        const name = form.name.trim();

        if (!name || name.length > 100) {
            return "Zone name must contain 1 to 100 characters.";
        }

        if (
            !["High", "Medium", "Low"].includes(
                form.risk_level
            )
        ) {
            return "Please select a valid risk level.";
        }

        if (
            form.latitude.trim() === "" ||
            form.longitude.trim() === "" ||
            form.radius_meters.trim() === ""
        ) {
            return "Coordinates and radius are required.";
        }

        const latitude = Number(form.latitude);
        const longitude = Number(form.longitude);
        const radius = Number(form.radius_meters);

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

        if (
            !Number.isFinite(radius) ||
            radius <= 0
        ) {
            return "Radius must be greater than zero.";
        }

        return "";
    };

    // Create or update a risk zone
    const handleSubmit = async (event) => {
        event.preventDefault();

        if (saving) return;

        setError("");
        setNotice("");

        const validationError = validateForm();

        if (validationError) {
            setError(validationError);
            return;
        }

        // Prevent writes until scheduler integration
        if (!writesEnabled) {
            setNotice(
                "Zone details are valid. Saving will be enabled after scheduler integration."
            );
            return;
        }

        setSaving(true);

        try {
            const payload = {
                name: form.name.trim(),
                risk_level: form.risk_level,
                latitude: Number(form.latitude),
                longitude: Number(form.longitude),
                radius_meters: Number(form.radius_meters),
            };

            const url = isEditing
                ? `${API_URL}/${zone.id}`
                : API_URL;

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
                    "Failed to save risk zone"
                );
            }

            onSaved?.(data.zone, data.message);

        } catch (err) {
            setError(err.message);

        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog
            ref={dialogRef}
            className="rz-form-dialog"
            aria-labelledby="rz-form-title"
            onCancel={(event) => {
                event.preventDefault();

                if (!saving) {
                    onClose();
                }
            }}
        >
            {/* Form header */}
            <div className="rz-form-header">

                <div className="rz-form-heading">

                    <div className="rz-form-heading-icon">
                        {isEditing
                            ? <Pencil size={24} />
                            : <MapPin size={24} />}
                    </div>

                    <div>
                        <h2 id="rz-form-title">
                            {isEditing
                                ? "Edit Risk Zone"
                                : "Add Risk Zone"}
                        </h2>

                        <p>
                            Configure zone location and risk level.
                        </p>
                    </div>

                </div>

                <button
                    type="button"
                    className="rz-form-close"
                    aria-label="Close risk zone form"
                    onClick={onClose}
                    disabled={saving}
                >
                    <X size={22} />
                </button>

            </div>

            <form
                className="rz-zone-form"
                onSubmit={handleSubmit}
                noValidate
            >
                {!writesEnabled && (
                    <div className="rz-form-info">
                        <Info size={19} />

                        <span>
              Form preview mode. Database saving
              will be enabled after scheduler
              integration.
            </span>
                    </div>
                )}

                {error && (
                    <div
                        className="rz-form-error"
                        role="alert"
                    >
                        <AlertCircle size={20} />
                        <span>{error}</span>
                    </div>
                )}

                {notice && (
                    <div
                        className="rz-form-success"
                        role="status"
                    >
                        <CheckCircle size={20} />
                        <span>{notice}</span>
                    </div>
                )}

                <fieldset disabled={saving}>

                    {/* Zone name */}
                    <div className="rz-form-field">
                        <label htmlFor="rz-zone-name">
                            Zone Name *
                        </label>

                        <input
                            id="rz-zone-name"
                            name="name"
                            type="text"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="Enter zone name"
                            maxLength={100}
                            required
                            autoFocus
                        />
                    </div>

                    {/* Risk level */}
                    <div className="rz-form-field">
                        <label id="rz-level-label">
                            Risk Level *
                        </label>

                        <div
                            className="rz-risk-options"
                            role="radiogroup"
                            aria-labelledby="rz-level-label"
                        >
                            {["Low", "Medium", "High"].map(
                                (level) => (
                                    <label
                                        key={level}
                                        className={
                                            `rz-risk-option ${
                                                level.toLowerCase()
                                            } ${
                                                form.risk_level === level
                                                    ? "selected"
                                                    : ""
                                            }`
                                        }
                                    >
                                        <input
                                            type="radio"
                                            name="risk_level"
                                            value={level}
                                            checked={
                                                form.risk_level === level
                                            }
                                            onChange={handleChange}
                                        />

                                        {level} Risk
                                    </label>
                                )
                            )}
                        </div>
                    </div>

                    {/* Coordinates */}
                    <div className="rz-form-coordinate-grid">

                        <div className="rz-form-field">
                            <label htmlFor="rz-latitude">
                                Latitude *
                            </label>

                            <input
                                id="rz-latitude"
                                name="latitude"
                                type="number"
                                min={-90}
                                max={90}
                                step="any"
                                placeholder="e.g. 6.4700"
                                value={form.latitude}
                                onChange={handleChange}
                                required
                            />

                            <small>Range: -90 to 90</small>
                        </div>

                        <div className="rz-form-field">
                            <label htmlFor="rz-longitude">
                                Longitude *
                            </label>

                            <input
                                id="rz-longitude"
                                name="longitude"
                                type="number"
                                min={-180}
                                max={180}
                                step="any"
                                placeholder="e.g. 81.0400"
                                value={form.longitude}
                                onChange={handleChange}
                                required
                            />

                            <small>Range: -180 to 180</small>
                        </div>

                    </div>

                    {/* Radius */}
                    <div className="rz-form-field">
                        <label htmlFor="rz-radius">
                            Radius (meters) *
                        </label>

                        <input
                            id="rz-radius"
                            name="radius_meters"
                            type="number"
                            step="any"
                            placeholder="e.g. 2000"
                            value={form.radius_meters}
                            onChange={handleChange}
                            required
                        />

                        <small>
                            Enter a positive radius in meters.
                        </small>

                    </div>

                    {/* Interactive map location selector */}
                    <RiskZoneMapSelector
                        latitude={form.latitude}
                        longitude={form.longitude}
                        radius={form.radius_meters}
                        riskLevel={form.risk_level}
                        onLocationChange={handleMapLocationChange}
                        disabled={saving}
                    />

                </fieldset>

                {/* Form actions */}
                <div className="rz-form-actions">

                    <button
                        type="button"
                        className="rz-form-cancel-btn"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        className="rz-form-save-btn"
                        disabled={saving}
                    >
                        <Save size={17} />

                        {saving
                            ? "Saving..."
                            : !writesEnabled
                                ? "Validate Details"
                                : isEditing
                                    ? "Save Changes"
                                    : "Create Risk Zone"}
                    </button>

                </div>

            </form>
        </dialog>
    );
}

export default RiskZoneForm;