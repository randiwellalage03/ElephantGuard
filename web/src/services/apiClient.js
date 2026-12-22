const API_ORIGIN = "http://localhost:5000";

let csrfToken = null;
let sessionVersion = 0;

const unauthorizedListeners = new Set();

export function setApiSession(token) {
    if (csrfToken !== token) {
        csrfToken = token;
        sessionVersion++;
    }
}

export function getApiSessionVersion() {
    return sessionVersion;
}

export function subscribeUnauthorized(listener) {
    unauthorizedListeners.add(listener);

    return () => {
        unauthorizedListeners.delete(listener);
    };
}

export async function apiFetch(url, options = {}) {
    const requestUrl = new URL(url, API_ORIGIN);

    // Only allow ElephantGuard backend API requests
    if (
        requestUrl.origin !== API_ORIGIN ||
        !requestUrl.pathname.startsWith("/api/")
    ) {
        throw new Error("Invalid API destination");
    }

    const method = (
        options.method || "GET"
    ).toUpperCase();

    const headers = new Headers(options.headers);

    const isWriteRequest =
        method !== "GET" && method !== "HEAD";

    const requestVersion = sessionVersion;

    if (isWriteRequest) {
        if (!csrfToken) {
            throw new Error("No active authentication session");
        }

        headers.set("X-CSRF-Token", csrfToken);
    } else {
        headers.delete("X-CSRF-Token");
    }

    const response = await fetch(requestUrl, {
        ...options,
        method,
        headers,
        credentials: "include",
        cache: "no-store",
        redirect: "error",
    });

    // Ignore responses belonging to an older session
    if (requestVersion !== sessionVersion) {
        throw new DOMException(
            "Authentication session changed",
            "AbortError"
        );
    }

    // Handle expired or invalid authenticated sessions
    if (response.status === 401 && csrfToken) {
        setApiSession(null);

        unauthorizedListeners.forEach((listener) => {
            listener();
        });
    }

    return response;
}