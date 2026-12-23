import {
    createContext,
    useContext,
    useEffect,
    useState,
    useCallback,
    useRef,
} from "react";

import { useAuth } from "./AuthContext";
import { apiFetch } from "../services/apiClient";

const API_URL =
    "http://localhost:5000/api/settings/preferences";

const VALID_INTERVALS = [15, 30, 60, 120];

const DEFAULT_PREFERENCES = {
    dashboard_refresh_seconds: 30,
    notification_refresh_seconds: 30,
};

const RefreshPreferencesContext =
    createContext(null);

// Validate received preference values
function isValidPreferences(preferences) {
    return (
        preferences &&
        VALID_INTERVALS.includes(
            preferences.dashboard_refresh_seconds
        ) &&
        VALID_INTERVALS.includes(
            preferences.notification_refresh_seconds
        )
    );
}

export function RefreshPreferencesProvider({
                                               children,
                                           }) {
    const { user } = useAuth();

    const userId = user?.id;

    const [saved, setSaved] = useState(null);

    const requestVersion = useRef(0);

    // Load saved preferences after authentication
    useEffect(() => {
        if (!userId) return;

        const controller = new AbortController();

        const version = ++requestVersion.current;

        async function loadPreferences() {
            try {
                const response = await apiFetch(
                    API_URL,
                    {
                        signal: controller.signal,
                        cache: "no-store",
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        "Unable to load preferences."
                    );
                }

                const data = await response.json();

                if (
                    data.success !== true ||
                    !isValidPreferences(data.preferences) ||
                    data.preferences.user_id !== userId
                ) {
                    throw new Error(
                        "Invalid preferences response."
                    );
                }

                if (
                    !controller.signal.aborted &&
                    version === requestVersion.current
                ) {
                    setSaved({
                        userId,
                        preferences: data.preferences,
                    });
                }

            } catch (error) {
                if (
                    !controller.signal.aborted &&
                    version === requestVersion.current
                ) {
                    console.warn(
                        "Unable to load refresh preferences. Using defaults."
                    );
                }
            }
        }

        loadPreferences();

        return () => {
            controller.abort();
        };

    }, [userId]);

    // Apply newly saved preferences immediately
    const applyPreferences = useCallback(
        (preferences) => {
            if (
                !userId ||
                !isValidPreferences(preferences) ||
                preferences.user_id !== userId
            ) {
                return;
            }

            // Prevent an older API response from
            // overwriting newly saved preferences.
            requestVersion.current++;

            setSaved({
                userId,
                preferences,
            });
        },
        [userId]
    );

    // Never reuse another user's preferences
    const preferences =
        saved?.userId === userId
            ? saved.preferences
            : DEFAULT_PREFERENCES;

    const value = {
        dashboardRefreshSeconds:
        preferences.dashboard_refresh_seconds,

        notificationRefreshSeconds:
        preferences.notification_refresh_seconds,

        applyPreferences,
    };

    return (
        <RefreshPreferencesContext.Provider
            value={value}
        >
            {children}
        </RefreshPreferencesContext.Provider>
    );
}

export function useRefreshPreferences() {
    const context = useContext(
        RefreshPreferencesContext
    );

    if (!context) {
        throw new Error(
            "useRefreshPreferences must be used inside RefreshPreferencesProvider."
        );
    }

    return context;
}