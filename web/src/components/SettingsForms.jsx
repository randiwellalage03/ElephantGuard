import { useRef, useState } from "react";

import {
    Save,
    LockKeyhole,
    AlertCircle,
    CheckCircle,
    RotateCcw,
    LoaderCircle,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";

const API_URL = "http://localhost:5000/api";

const PREFERENCE_INTERVALS = [15, 30, 60, 120];

const SCHEDULER_INTERVALS = [60, 120, 180, 300];

const MIN_PASSWORD_LENGTH = 8;

// Authenticated API write request
async function saveSettings(
    path,
    method,
    body
) {
    const response = await apiFetch(
        `${API_URL}${path}`,
        {
            method,

            headers: {
                "Content-Type": "application/json",
            },

            body: JSON.stringify(body),
        }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok || data?.success !== true) {
        throw new Error(
            data?.message || "Unable to save changes."
        );
    }

    return data;
}

// Reusable save handling
function useSettingsMutation(onBusy) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const inProgress = useRef(false);

    const run = async (action, successMessage) => {
        if (inProgress.current) return;

        inProgress.current = true;

        setSaving(true);
        setError("");
        setNotice("");

        onBusy?.(1);

        try {
            await action();

            setNotice(successMessage);

        } catch (err) {
            setError(
                err.message || "Unable to save changes."
            );

        } finally {
            inProgress.current = false;

            setSaving(false);

            onBusy?.(-1);
        }
    };

    return {
        saving,
        error,
        notice,
        run,
    };
}

// Reusable form feedback
function FormFeedback({ error, notice }) {
    return (
        <>
            {error && (
                <div
                    className="eg-settings-form-error"
                    role="alert"
                >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {notice && !error && (
                <div
                    className="eg-settings-form-success"
                    role="status"
                >
                    <CheckCircle size={18} />
                    <span>{notice}</span>
                </div>
            )}
        </>
    );
}

// Reusable save button
function SaveButton({
                        saving,
                        disabled = false,
                        label,
                        icon: Icon = Save,
                    }) {
    return (
        <button
            type="submit"
            className="eg-settings-save-btn"
            disabled={saving || disabled}
        >
            {saving ? (
                <LoaderCircle
                    size={17}
                    className="eg-settings-spinning"
                />
            ) : (
                <Icon size={17} />
            )}

            {saving ? "Saving..." : label}
        </button>
    );
}

// Reusable interval selector
function IntervalSelect({
                            label,
                            value,
                            onChange,
                            options,
                            disabled,
                        }) {
    return (
        <label className="eg-settings-form-field">
            <span>{label}</span>

            <select
                value={value}
                onChange={(event) =>
                    onChange(Number(event.target.value))
                }
                disabled={disabled}
            >
                {options.map((interval) => (
                    <option
                        key={interval}
                        value={interval}
                    >
                        {interval} seconds
                    </option>
                ))}
            </select>
        </label>
    );
}

// ====================================
// PROFILE FORM
// ====================================

export function ProfileForm({
                                profile,
                                onSaved,
                                onBusy,
                            }) {
    const [fullName, setFullName] = useState(
        profile.full_name || ""
    );

    const mutation = useSettingsMutation(onBusy);

    const handleSubmit = (event) => {
        event.preventDefault();

        mutation.run(
            async () => {
                const name = fullName.trim();

                if (
                    name.length < 2 ||
                    name.length > 100
                ) {
                    throw new Error(
                        "Full name must contain 2 to 100 characters."
                    );
                }

                const data = await saveSettings(
                    "/auth/profile",
                    "PATCH",
                    {
                        full_name: name,
                    }
                );

                setFullName(data.user.full_name);

                onSaved?.(data.user);
            },

            "Profile updated successfully."
        );
    };

    return (
        <form
            className="eg-settings-form"
            onSubmit={handleSubmit}
        >
            <label className="eg-settings-form-field">
                <span>Edit Full Name</span>

                <input
                    type="text"
                    value={fullName}
                    onChange={(event) =>
                        setFullName(event.target.value)
                    }
                    maxLength={100}
                    required
                    autoComplete="name"
                    disabled={mutation.saving}
                />
            </label>

            <FormFeedback
                error={mutation.error}
                notice={mutation.notice}
            />

            <div className="eg-settings-form-actions">
                <SaveButton
                    saving={mutation.saving}
                    disabled={
                        fullName.trim() ===
                        profile.full_name
                    }
                    label="Save Profile"
                />
            </div>
        </form>
    );
}

// ====================================
// CHANGE PASSWORD FORM
// ====================================

export function PasswordForm({ onBusy }) {
    const [currentPassword, setCurrentPassword] =
        useState("");

    const [newPassword, setNewPassword] =
        useState("");

    const [confirmPassword, setConfirmPassword] =
        useState("");

    const [showPasswords, setShowPasswords] =
        useState(false);

    const mutation = useSettingsMutation(onBusy);

    const inputType = showPasswords
        ? "text"
        : "password";

    const handleSubmit = (event) => {
        event.preventDefault();

        mutation.run(
            async () => {
                if (
                    Array.from(newPassword).length <
                    MIN_PASSWORD_LENGTH
                ) {
                    throw new Error(
                        `New password must contain at least ` +
                        `${MIN_PASSWORD_LENGTH} characters.`
                    );
                }

                if (
                    newPassword !== confirmPassword
                ) {
                    throw new Error(
                        "New passwords do not match."
                    );
                }

                if (
                    currentPassword === newPassword
                ) {
                    throw new Error(
                        "New password must be different from current password."
                    );
                }

                await saveSettings(
                    "/auth/change-password",
                    "POST",
                    {
                        current_password:
                        currentPassword,

                        new_password:
                        newPassword,

                        confirm_password:
                        confirmPassword,
                    }
                );

                // Remove password values from form
                setCurrentPassword("");
                setNewPassword("");
                setConfirmPassword("");

                // Backend revoked the current session.
                // Reload so authentication is checked again.
                window.location.reload();
            },

            "Password changed successfully."
        );
    };

    return (
        <form
            className="eg-settings-form"
            onSubmit={handleSubmit}
        >
            <label className="eg-settings-form-field">
                <span>Current Password</span>

                <input
                    type={inputType}
                    value={currentPassword}
                    onChange={(event) =>
                        setCurrentPassword(
                            event.target.value
                        )
                    }
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    required
                    disabled={mutation.saving}
                />
            </label>

            <div className="eg-settings-form-grid">
                <label className="eg-settings-form-field">
                    <span>New Password</span>

                    <input
                        type={inputType}
                        value={newPassword}
                        onChange={(event) =>
                            setNewPassword(
                                event.target.value
                            )
                        }
                        placeholder="Enter new password"
                        autoComplete="new-password"
                        required
                        disabled={mutation.saving}
                    />

                    <small>
                        Minimum 8 characters.
                    </small>
                </label>

                <label className="eg-settings-form-field">
                    <span>Confirm New Password</span>

                    <input
                        type={inputType}
                        value={confirmPassword}
                        onChange={(event) =>
                            setConfirmPassword(
                                event.target.value
                            )
                        }
                        placeholder="Confirm new password"
                        autoComplete="new-password"
                        required
                        disabled={mutation.saving}
                    />
                </label>
            </div>

            <label className="eg-settings-checkbox">
                <input
                    type="checkbox"
                    checked={showPasswords}
                    onChange={(event) =>
                        setShowPasswords(
                            event.target.checked
                        )
                    }
                />

                Show passwords
            </label>

            <FormFeedback
                error={mutation.error}
                notice={mutation.notice}
            />

            <div className="eg-settings-form-actions">
                <SaveButton
                    saving={mutation.saving}

                    disabled={
                        !currentPassword ||
                        !newPassword ||
                        !confirmPassword
                    }

                    label="Change Password & Sign Out"

                    icon={LockKeyhole}
                />
            </div>
        </form>
    );
}

// ====================================
// USER PREFERENCES FORM
// ====================================

export function PreferencesForm({
                                    preferences,
                                    onSaved,
                                    onBusy,
                                }) {
    const [dashboardRefresh, setDashboardRefresh] =
        useState(
            preferences.dashboard_refresh_seconds
        );

    const [
        notificationRefresh,
        setNotificationRefresh,
    ] = useState(
        preferences.notification_refresh_seconds
    );

    const mutation = useSettingsMutation(onBusy);

    const hasChanges =
        dashboardRefresh !==
        preferences.dashboard_refresh_seconds ||
        notificationRefresh !==
        preferences.notification_refresh_seconds;

    const handleSubmit = (event) => {
        event.preventDefault();

        mutation.run(
            async () => {
                const data = await saveSettings(
                    "/settings/preferences",
                    "PATCH",
                    {
                        dashboard_refresh_seconds:
                        dashboardRefresh,

                        notification_refresh_seconds:
                        notificationRefresh,
                    }
                );

                onSaved?.(data.preferences);
            },

            "Preferences saved successfully."
        );
    };

    const restoreDefaults = () => {
        setDashboardRefresh(30);
        setNotificationRefresh(30);
    };

    return (
        <form
            className="eg-settings-form"
            onSubmit={handleSubmit}
        >
            <IntervalSelect
                label="Dashboard Refresh Interval"
                value={dashboardRefresh}
                onChange={setDashboardRefresh}
                options={PREFERENCE_INTERVALS}
                disabled={mutation.saving}
            />

            <IntervalSelect
                label="Notification Refresh Interval"
                value={notificationRefresh}
                onChange={setNotificationRefresh}
                options={PREFERENCE_INTERVALS}
                disabled={mutation.saving}
            />

            <FormFeedback
                error={mutation.error}
                notice={mutation.notice}
            />

            <div className="eg-settings-form-actions">
                <button
                    type="button"
                    className="eg-settings-secondary-btn"
                    onClick={restoreDefaults}
                    disabled={mutation.saving}
                >
                    <RotateCcw size={16} />
                    Restore Defaults
                </button>

                <SaveButton
                    saving={mutation.saving}
                    disabled={!hasChanges}
                    label="Save Preferences"
                />
            </div>
        </form>
    );
}

// ====================================
// ADMIN SYSTEM SETTINGS FORM
// ====================================

export function SystemSettingsForm({
                                       settings,
                                       onSaved,
                                       onBusy,
                                   }) {
    const [interval, setInterval] = useState(
        settings.gps_scheduler_interval_seconds
    );

    const mutation = useSettingsMutation(onBusy);

    const hasChanges =
        interval !==
        settings.gps_scheduler_interval_seconds;

    const handleSubmit = (event) => {
        event.preventDefault();

        mutation.run(
            async () => {
                const data = await saveSettings(
                    "/settings/system",
                    "PATCH",
                    {
                        gps_scheduler_interval_seconds:
                        interval,
                    }
                );

                onSaved?.(data.settings);
            },

            "System settings saved successfully."
        );
    };

    return (
        <form
            className="eg-settings-form"
            onSubmit={handleSubmit}
        >
            <IntervalSelect
                label="GPS Scheduler Interval"
                value={interval}
                onChange={setInterval}
                options={SCHEDULER_INTERVALS}
                disabled={mutation.saving}
            />

            <p className="eg-settings-note">
                Changes will take effect after restarting
                the backend server.
            </p>

            <FormFeedback
                error={mutation.error}
                notice={mutation.notice}
            />

            <div className="eg-settings-form-actions">
                <SaveButton
                    saving={mutation.saving}
                    disabled={!hasChanges}
                    label="Save System Settings"
                />
            </div>
        </form>
    );
}