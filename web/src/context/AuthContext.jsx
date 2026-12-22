import {
    createContext,
    useContext,
    useEffect,
    useState,
    useCallback,
    useRef,
    Fragment,
} from "react";

import {
    LoaderCircle,
    AlertCircle,
} from "lucide-react";

import Login from "../pages/Login";

import {
    apiFetch,
    setApiSession,
    getApiSessionVersion,
    subscribeUnauthorized,
} from "../services/apiClient";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [auth, setAuth] = useState({
        status: "checking",
        user: null,
        notice: "",
    });

    const [retryCount, setRetryCount] = useState(0);
    const [signingOut, setSigningOut] = useState(false);
    const [logoutError, setLogoutError] = useState("");

    const logoutBusy = useRef(false);

    // Accept a verified backend authentication session
    const acceptSession = useCallback((data) => {
        if (
            !data?.user ||
            !["admin", "viewer"].includes(data.user.role) ||
            data.user.is_active !== true ||
            !/^[a-f0-9]{64}$/i.test(data.csrf_token || "")
        ) {
            throw new Error("Invalid authentication session");
        }

        setApiSession(data.csrf_token);

        setAuth({
            status: "authenticated",
            user: data.user,
            notice: "",
        });

        setLogoutError("");
    }, []);

    // Clear local authentication state
    const clearSession = useCallback((notice = "") => {
        setApiSession(null);

        setAuth({
            status: "guest",
            user: null,
            notice,
        });

        setLogoutError("");
    }, []);

    // Listen for unauthorized API responses
    useEffect(() => {
        return subscribeUnauthorized(() => {
            clearSession(
                "Your session is no longer active. Please sign in again."
            );
        });
    }, [clearSession]);

    // Restore an existing session on application startup
    useEffect(() => {
        let active = true;
        const controller = new AbortController();

        setApiSession(null);

        const restoreSession = async () => {
            try {
                const response = await apiFetch(
                    "/api/auth/me",
                    {
                        signal: controller.signal,
                    }
                );

                if (!active) return;

                if (response.status === 401) {
                    clearSession();
                    return;
                }

                if (!response.ok) {
                    throw new Error("Session verification failed");
                }

                const data = await response.json();

                if (active) {
                    acceptSession(data);
                }
            } catch (error) {
                if (
                    !active ||
                    error.name === "AbortError"
                ) {
                    return;
                }

                setAuth({
                    status: "error",
                    user: null,
                    notice:
                        "Unable to connect to ElephantGuard. Please check the backend and try again.",
                });
            }
        };

        restoreSession();

        return () => {
            active = false;
            controller.abort();
        };
    }, [
        retryCount,
        acceptSession,
        clearSession,
    ]);

    // Periodically verify the current user and session
    useEffect(() => {
        if (auth.status !== "authenticated") {
            return;
        }

        let active = true;
        let busy = false;
        let controller;

        const verifySession = async () => {
            if (busy) return;

            busy = true;

            controller = new AbortController();

            const version = getApiSessionVersion();

            try {
                const response = await apiFetch(
                    "/api/auth/me",
                    {
                        signal: controller.signal,
                    }
                );

                if (!response.ok) return;

                const data = await response.json();

                if (
                    active &&
                    version === getApiSessionVersion()
                ) {
                    acceptSession(data);
                }
            } catch {
                // Preserve the current session during
                // temporary network or backend failures.
            } finally {
                busy = false;
            }
        };

        const interval = setInterval(
            verifySession,
            60000
        );

        return () => {
            active = false;
            clearInterval(interval);
            controller?.abort();
        };
    }, [
        auth.status,
        auth.user?.id,
        acceptSession,
    ]);

    const retry = () => {
        setAuth({
            status: "checking",
            user: null,
            notice: "",
        });

        setRetryCount((previous) => previous + 1);
    };

    // Sign out through the backend
    const signOut = async () => {
        if (logoutBusy.current) return;

        logoutBusy.current = true;

        setSigningOut(true);
        setLogoutError("");

        const version = getApiSessionVersion();

        try {
            const response = await apiFetch(
                "/api/auth/logout",
                {
                    method: "POST",
                }
            );

            if (response.status === 401) {
                return;
            }

            if (!response.ok) {
                throw new Error("Unable to sign out");
            }

            if (version === getApiSessionVersion()) {
                clearSession(
                    "You have been signed out successfully."
                );
            }
        } catch {
            if (version === getApiSessionVersion()) {
                setLogoutError(
                    "Unable to sign out. Please try again."
                );
            }
        } finally {
            logoutBusy.current = false;
            setSigningOut(false);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user: auth.user,
                status: auth.status,
                notice: auth.notice,

                isAuthenticated:
                    auth.status === "authenticated",

                isAdmin: auth.user?.role === "admin",

                acceptSession,
                retry,
                signOut,
                signingOut,
                logoutError,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}


// Reusable authentication hook
export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used inside AuthProvider"
        );
    }

    return context;
}


// Protect the main application
export function AuthGate({ children }) {
    const {
        status,
        user,
        notice,
        acceptSession,
        retry,
    } = useAuth();

    if (status === "checking") {
        return (
            <main className="eg-login-page">
                <div className="eg-login-preview" role="status">

                    <LoaderCircle
                        size={42}
                        color="#238457"
                        className="eg-login-spinner"
                    />

                    <h2>ElephantGuard</h2>

                    <p>Verifying your session...</p>

                </div>
            </main>
        );
    }

    if (status === "error") {
        return (
            <main className="eg-login-page">
                <div className="eg-login-preview">

                    <AlertCircle
                        size={42}
                        color="#b91c1c"
                    />

                    <h2>Connection unavailable</h2>

                    <p role="alert">{notice}</p>

                    <button
                        className="eg-login-submit"
                        onClick={retry}
                    >
                        Try Again
                    </button>

                </div>
            </main>
        );
    }

    if (status !== "authenticated") {
        return (
            <Login
                onLogin={acceptSession}
                notice={notice}
            />
        );
    }

    return (
        <Fragment key={`${user.id}-${user.role}`}>
            {children}
        </Fragment>
    );
}