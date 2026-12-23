import { useEffect, useState } from "react";

import {
    Settings as SettingsIcon,
    UserRound,
    ShieldCheck,
    SlidersHorizontal,
    Server,
    RefreshCw,
    AlertCircle,
    Clock,
    LockKeyhole,
    Bell,
    Monitor,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../services/apiClient";
import {
    ProfileForm,
    PasswordForm,
    PreferencesForm,
    SystemSettingsForm,
} from "../components/SettingsForms";
import {
    useRefreshPreferences,
} from "../context/RefreshPreferencesContext";

import "./Settings.css";

const API_URL = "http://localhost:5000/api";

// Format timestamps using Sri Lanka time
function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Not available";
    }

    return date.toLocaleString("en-GB", {
        timeZone: "Asia/Colombo",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

// Reusable authenticated GET request
async function loadSettingsData(path, field, signal) {
    const response = await apiFetch(
        `${API_URL}${path}`,
        {
            signal,
            cache: "no-store",
        }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(
            data?.message || "Unable to load settings."
        );
    }

    if (
        data?.success !== true ||
        !data[field] ||
        typeof data[field] !== "object" ||
        Array.isArray(data[field])
    ) {
        throw new Error("Invalid settings response.");
    }

    return data[field];
}

// Reusable settings card
function SettingsCard({
                          icon: Icon,
                          title,
                          description,
                          children,
                          wide = false,
                      }) {
    return (
        <section
            className={`eg-settings-card ${
                wide ? "eg-settings-wide" : ""
            }`}
        >
            <div className="eg-settings-card-header">
                <div className="eg-settings-card-icon">
                    <Icon size={22} />
                </div>

                <div>
                    <h2>{title}</h2>
                    <p>{description}</p>
                </div>
            </div>

            <div className="eg-settings-card-body">
                {children}
            </div>
        </section>
    );
}

// Reusable information field
function InfoField({ label, value }) {
    return (
        <div className="eg-settings-field">
            <span>{label}</span>
            <strong>{value ?? "Not available"}</strong>
        </div>
    );
}

// Section error state
function SectionError({ message }) {
    return (
        <div
            className="eg-settings-error"
            role="alert"
        >
            <AlertCircle size={19} />
            <div>
                <strong>Unable to load data</strong>
                <p>{message}</p>
            </div>
        </div>
    );
}

// Reusable interval display
function IntervalField({
                           icon: Icon,
                           label,
                           value,
                       }) {
    return (
        <div className="eg-settings-interval">
            <div className="eg-settings-interval-icon">
                <Icon size={19} />
            </div>

            <div>
                <span>{label}</span>
                <strong>
                    {Number.isInteger(value)
                        ? `${value} seconds`
                        : "Not available"}
                </strong>
            </div>
        </div>
    );
}

function SettingsPage({ onProfileUpdated }) {
    const { user, isAdmin } = useAuth();

    const { applyPreferences } =
        useRefreshPreferences();

    const userId = user?.id;

    const [profile, setProfile] = useState(null);
    const [preferences, setPreferences] = useState(null);
    const [systemSettings, setSystemSettings] =
        useState(null);

    const [errors, setErrors] = useState({});

    const [loading, setLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [savingCount, setSavingCount] = useState(0);

    const handleSavingChange = (amount) => {
        setSavingCount((previous) =>
            Math.max(0, previous + amount)
        );
    };

    const handleProfileSaved = (updatedUser) => {
        setProfile(updatedUser);

        onProfileUpdated?.(updatedUser);
    };

    const handlePreferencesSaved = (
        updatedPreferences
    ) => {
        setPreferences(updatedPreferences);

        applyPreferences(updatedPreferences);
    };

    useEffect(() => {
        if (!userId) {
            setLoading(false);
            return;
        }

        const controller = new AbortController();

        let active = true;

        async function fetchSettings() {
            setLoading(true);
            setErrors({});

            setProfile(null);
            setPreferences(null);
            setSystemSettings(null);
            setLastUpdated(null);

            const requests = [
                {
                    key: "profile",
                    path: "/auth/profile",
                    field: "user",
                    setter: setProfile,
                },
                {
                    key: "preferences",
                    path: "/settings/preferences",
                    field: "preferences",

                    setter: (value) => {
                        setPreferences(value);
                        applyPreferences(value);
                    },
                },
            ];

            // Only Admin users request system settings
            if (isAdmin) {
                requests.push({
                    key: "system",
                    path: "/settings/system",
                    field: "settings",
                    setter: setSystemSettings,
                });
            }

            const results = await Promise.allSettled(
                requests.map((request) =>
                    loadSettingsData(
                        request.path,
                        request.field,
                        controller.signal
                    )
                )
            );

            if (!active) return;

            const nextErrors = {};
            let successCount = 0;

            results.forEach((result, index) => {
                const request = requests[index];

                if (result.status === "fulfilled") {
                    request.setter(result.value);
                    successCount++;
                } else {
                    nextErrors[request.key] =
                        result.reason?.message ||
                        "Unable to load settings.";
                }
            });

            setErrors(nextErrors);

            if (successCount === requests.length) {
                setLastUpdated(new Date());
            }

            setLoading(false);
        }

        fetchSettings();

        return () => {
            active = false;
            controller.abort();
        };
    }, [
        userId,
        isAdmin,
        refreshKey,
        applyPreferences,
    ]);

    const initials = profile?.full_name
        ?.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("") || "?";

    return (
        <div className="eg-settings-page">
            {/* Page Header */}
            <header className="eg-settings-header">
                <div>
                    <h1>
                        <SettingsIcon size={27} />
                        Account & System Settings
                    </h1>

                    <p>
                        Manage your account and application
                        preferences.
                    </p>

                    <small className="eg-settings-last-updated">
                        <Clock size={13} />
                        Last updated:{" "}
                        {lastUpdated
                            ? formatDate(lastUpdated)
                            : "Not updated yet"}
                    </small>
                </div>

                <button
                    type="button"
                    className="eg-settings-refresh-btn"
                    disabled={loading || savingCount > 0}
                    onClick={() =>
                        setRefreshKey((value) => value + 1)
                    }
                >
                    <RefreshCw
                        size={17}
                        className={
                            loading
                                ? "eg-settings-spinning"
                                : ""
                        }
                    />

                    {loading ? "Loading..." : "Refresh"}
                </button>
            </header>

            {loading ? (
                <div
                    className="eg-settings-loading"
                    role="status"
                >
                    <RefreshCw
                        size={26}
                        className="eg-settings-spinning"
                    />
                    Loading settings...
                </div>
            ) : (
                <div className="eg-settings-grid">

                    {/* Account Profile */}
                    <SettingsCard
                        icon={UserRound}
                        title="Account Profile"
                        description="Your personal account information."
                        wide
                    >
                        {errors.profile ? (
                            <SectionError
                                message={errors.profile}
                            />
                        ) : profile ? (
                            <>
                                <div className="eg-settings-profile">
                                    <div className="eg-settings-avatar">
                                        {initials}
                                    </div>

                                    <div className="eg-settings-profile-name">
                                        <h3>
                                            {profile.full_name}
                                        </h3>
                                        <p>{profile.email}</p>
                                    </div>

                                    <span className="eg-settings-role">
                                        {profile.role === "admin"
                                            ? "Admin"
                                            : "Viewer"}
                                    </span>
                                </div>

                                <div className="eg-settings-info-grid">
                                    <InfoField
                                        label="Full Name"
                                        value={profile.full_name}
                                    />

                                    <InfoField
                                        label="Email Address"
                                        value={profile.email}
                                    />

                                    <InfoField
                                        label="Account Role"
                                        value={
                                            profile.role === "admin"
                                                ? "Administrator"
                                                : "Viewer"
                                        }
                                    />

                                    <InfoField
                                        label="Account Status"
                                        value={
                                            <span
                                                className={
                                                    profile.is_active
                                                        ? "eg-settings-active"
                                                        : "eg-settings-inactive"
                                                }
                                            >
                                                {profile.is_active
                                                    ? "Active"
                                                    : "Inactive"}
                                            </span>
                                        }
                                    />

                                    <InfoField
                                        label="Account Created"
                                        value={formatDate(
                                            profile.created_at
                                        )}
                                    />

                                    <InfoField
                                        label="Last Login"
                                        value={formatDate(
                                            profile.last_login_at
                                        )}
                                    />
                                </div>

                                <ProfileForm
                                    profile={profile}
                                    onSaved={handleProfileSaved}
                                    onBusy={handleSavingChange}
                                />

                            </>
                        ) : null}
                    </SettingsCard>

                    {/* Account Security */}
                    <SettingsCard
                        icon={ShieldCheck}
                        title="Account Security"
                        description="Password management and account protection."
                        wide
                    >
                        <div className="eg-settings-security">
                            <div className="eg-settings-security-icon">
                                <LockKeyhole size={24} />
                            </div>

                            <div>
                                <h3>Change Password</h3>

                                <p>
                                    Changing your password will require
                                    you to sign in again. Existing
                                    sessions will be invalidated.
                                </p>
                            </div>
                        </div>

                        <PasswordForm
                            onBusy={handleSavingChange}
                        />
                    </SettingsCard>

                    {/* User Preferences */}
                    <SettingsCard
                        icon={SlidersHorizontal}
                        title="User Preferences"
                        description="Customize your refresh intervals."
                        wide={!isAdmin}
                    >
                        {errors.preferences ? (
                            <SectionError
                                message={errors.preferences}
                            />
                        ) : preferences ? (
                            <>
                                <PreferencesForm
                                    preferences={preferences}
                                    onSaved={handlePreferencesSaved}
                                    onBusy={handleSavingChange}
                                />

                                <p className="eg-settings-note">
                                    {preferences.updated_at
                                        ? `Saved: ${formatDate(
                                            preferences.updated_at
                                        )}`
                                        : "Using default preferences."}
                                </p>
                            </>
                        ) : null}
                    </SettingsCard>

                    {/* Admin-only System Settings */}
                    {isAdmin && (
                        <SettingsCard
                            icon={Server}
                            title="System Settings"
                            description="GPS alert generation configuration."
                        >
                            {errors.system ? (
                                <SectionError
                                    message={errors.system}
                                />
                            ) : systemSettings ? (
                                <>
                                    <SystemSettingsForm
                                        settings={systemSettings}
                                        onSaved={setSystemSettings}
                                        onBusy={handleSavingChange}
                                    />

                                    <div className="eg-settings-demo-note">
                                        <AlertCircle size={18} />

                                        <span>
                                            Stored demo GPS monitoring.
                                            Not a live safety alert system.
                                        </span>
                                    </div>

                                    <p className="eg-settings-note">
                                        Last saved:{" "}
                                        {formatDate(
                                            systemSettings.updated_at
                                        )}
                                    </p>
                                </>
                            ) : null}
                        </SettingsCard>
                    )}

                </div>
            )}
        </div>
    );
}

export default SettingsPage;