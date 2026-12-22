import { useState } from "react";
import {
    Leaf,
    Mail,
    LockKeyhole,
    Eye,
    EyeOff,
    ShieldCheck,
    ArrowRight,
    AlertCircle,
    LoaderCircle,
} from "lucide-react";

import "./Login.css";

const AUTH_API = "http://localhost:5000/api/auth";

function Login({ onLogin, notice = "" }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (loading) return;

        setError("");

        if (!email.trim() || !password) {
            setError("Please enter your email and password.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(`${AUTH_API}/login`, {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: email.trim().toLowerCase(),
                    password,
                }),
            });

            if (response.status === 429) {
                throw new Error(
                    "Too many login attempts. Please try again later."
                );
            }

            if (
                response.status === 400 ||
                response.status === 401
            ) {
                throw new Error(
                    "Invalid email or password."
                );
            }

            if (response.status === 403) {
                throw new Error(
                    "Sign-in request denied. Please check your configuration."
                );
            }

            if (!response.ok) {
                throw new Error(
                    "Unable to sign in. Please try again."
                );
            }

            const data = await response.json();

            if (!data.success || !data.user) {
                throw new Error(
                    "Authentication failed. Please try again."
                );
            }

            // Verify that the browser session works
            const sessionResponse = await fetch(
                `${AUTH_API}/me`,
                {
                    credentials: "include",
                    cache: "no-store",
                }
            );

            if (!sessionResponse.ok) {
                throw new Error(
                    "Unable to verify your login session."
                );
            }

            const sessionData = await sessionResponse.json();

            if (
                !sessionData.user ||
                !sessionData.csrf_token
            ) {
                throw new Error(
                    "Invalid session response."
                );
            }

            onLogin(sessionData);
        } catch (err) {
            setError(
                err instanceof TypeError
                    ? "Unable to connect to ElephantGuard. Please check whether the backend is running."
                    : err.message
            );
        } finally {
            setPassword("");
            setShowPassword(false);
            setLoading(false);
        }
    };

    return (
        <main className="eg-login-page">
            <div className="eg-login-container">

                {/* Brand panel */}
                <section className="eg-login-brand">

                    <div className="eg-login-logo">
                        <Leaf size={32} />
                        <span>ElephantGuard</span>
                    </div>

                    <div className="eg-login-brand-content">
                        <div className="eg-login-brand-icon">
                            <ShieldCheck size={38} />
                        </div>

                        <h1>
                            Protecting wildlife.
                            Supporting communities.
                        </h1>

                        <p>
                            Monitor elephant movements, manage risk zones
                            and stay informed with early warnings.
                        </p>
                    </div>

                    <div className="eg-login-brand-footer">
                        Wildlife Monitoring System
                    </div>

                </section>

                {/* Login form */}
                <section className="eg-login-form-panel">
                    <div className="eg-login-form-content">

                        <div className="eg-login-heading">
                            <h2>Welcome back</h2>

                            <p>
                                Sign in to your ElephantGuard account.
                            </p>
                        </div>

                        {notice && !error && (
                            <div className="eg-login-info" role="status">
                                <ShieldCheck size={20} />
                                <span>{notice}</span>
                            </div>
                        )}

                        {error && (
                            <div
                                className="eg-login-error"
                                role="alert"
                            >
                                <AlertCircle size={21} />

                                <div>
                                    <strong>Sign in unsuccessful</strong>
                                    <p>{error}</p>
                                </div>
                            </div>
                        )}

                        <form
                            className="eg-login-form"
                            onSubmit={handleSubmit}
                        >

                            <div className="eg-login-field">

                                <label htmlFor="login-email">
                                    Email address
                                </label>

                                <div className="eg-login-input-wrapper">
                                    <Mail size={19} />

                                    <input
                                        id="login-email"
                                        type="email"
                                        name="email"
                                        placeholder="Enter your email"
                                        autoComplete="username"
                                        maxLength={254}
                                        value={email}
                                        onChange={(event) =>
                                            setEmail(event.target.value)
                                        }
                                        disabled={loading}
                                        required
                                    />
                                </div>

                            </div>

                            <div className="eg-login-field">

                                <label htmlFor="login-password">
                                    Password
                                </label>

                                <div className="eg-login-input-wrapper">
                                    <LockKeyhole size={19} />

                                    <input
                                        id="login-password"
                                        type={
                                            showPassword
                                                ? "text"
                                                : "password"
                                        }
                                        name="password"
                                        placeholder="Enter your password"
                                        autoComplete="current-password"
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(event.target.value)
                                        }
                                        disabled={loading}
                                        required
                                    />

                                    <button
                                        type="button"
                                        className="eg-login-password-toggle"
                                        aria-label={
                                            showPassword
                                                ? "Hide password"
                                                : "Show password"
                                        }
                                        aria-pressed={showPassword}
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        disabled={loading}
                                    >
                                        {showPassword ? (
                                            <EyeOff size={19} />
                                        ) : (
                                            <Eye size={19} />
                                        )}
                                    </button>

                                </div>

                            </div>

                            <button
                                type="submit"
                                className="eg-login-submit"
                                disabled={loading}
                            >
                                {loading ? (
                                    <>
                                        <LoaderCircle
                                            size={20}
                                            className="eg-login-spinner"
                                        />
                                        Signing in...
                                    </>
                                ) : (
                                    <>
                                        Sign In
                                        <ArrowRight size={19} />
                                    </>
                                )}
                            </button>

                        </form>

                        <div className="eg-login-security-note">
                            <ShieldCheck size={16} />
                            <span>Authorized personnel only</span>
                        </div>

                    </div>
                </section>

            </div>
        </main>
    );
}

export default Login;