import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
    RefreshPreferencesProvider,
} from "./context/RefreshPreferencesContext";

import "./index.css";

import App from "./App.jsx";

import {
    AuthProvider,
    AuthGate,
} from "./context/AuthContext";

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <AuthProvider>
            <AuthGate>
                <RefreshPreferencesProvider>
                    <App />
                </RefreshPreferencesProvider>
            </AuthGate>
        </AuthProvider>
    </StrictMode>
);