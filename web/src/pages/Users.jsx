import { useEffect, useState } from "react";

import {
    UsersRound,
    UserPlus,
    UserCheck,
    ShieldCheck,
    RefreshCw,
    Search,
    Pencil,
    AlertCircle,
    CheckCircle2,
    X,
} from "lucide-react";

import { apiFetch } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";

import "./Users.css";

const API_URL = "http://localhost:5000/api/users";

const emptyForm = {
    full_name: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "viewer",
    is_active: true,
};

function formatDate(value) {
    if (!value) return "Never";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Unknown";
    }

    return date.toLocaleString("en-LK", {
        timeZone: "Asia/Colombo",
    });
}

function Users() {
    const { user, isAdmin } = useAuth();

    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [saving, setSaving] = useState(false);

    const [loadError, setLoadError] = useState("");
    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");

    const [refreshKey, setRefreshKey] = useState(0);

    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");

    const [formMode, setFormMode] = useState(null);
    const [selectedUser, setSelectedUser] = useState(null);

    const [form, setForm] = useState({
        ...emptyForm,
    });

    // Load registered users
    useEffect(() => {
        if (!isAdmin) return;

        let active = true;

        const controller = new AbortController();

        const fetchUsers = async () => {
            setLoading(true);
            setLoadError("");

            try {
                const response = await apiFetch(API_URL, {
                    signal: controller.signal,
                });

                const data = await response.json();

                if (
                    !response.ok ||
                    !data.success ||
                    !Array.isArray(data.users)
                ) {
                    throw new Error(
                        data.message || "Failed to load users"
                    );
                }

                if (active) {
                    setUsers(data.users);
                    setHasLoaded(true);
                }
            } catch (error) {
                if (
                    active &&
                    error.name !== "AbortError"
                ) {
                    setLoadError(error.message);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        fetchUsers();

        return () => {
            active = false;
            controller.abort();
        };
    }, [isAdmin, refreshKey]);


    // Refresh user list
    const refreshUsers = () => {
        setRefreshKey((previous) => previous + 1);
    };


    // Open create account form
    const openAddForm = () => {
        if (!isAdmin) return;

        setForm({ ...emptyForm });
        setSelectedUser(null);
        setFormError("");
        setSuccess("");
        setFormMode("create");
    };


    // Open edit access form
    const openEditForm = (selected) => {
        if (
            !isAdmin ||
            selected.id === user.id
        ) {
            return;
        }

        setSelectedUser(selected);

        setForm({
            ...emptyForm,
            full_name: selected.full_name,
            email: selected.email,
            role: selected.role,
            is_active: selected.is_active,
        });

        setFormError("");
        setSuccess("");
        setFormMode("edit");
    };


    // Close and clear form
    const closeForm = () => {
        setFormMode(null);
        setSelectedUser(null);
        setForm({ ...emptyForm });
        setFormError("");
    };


    // Create account or update access
    const handleSubmit = async (event) => {
        event.preventDefault();

        if (
            !isAdmin ||
            saving ||
            !formMode
        ) {
            return;
        }

        setFormError("");
        setSuccess("");

        const isEditing = formMode === "edit";

        if (
            isEditing &&
            (
                !selectedUser ||
                selectedUser.id === user.id
            )
        ) {
            setFormError(
                "You cannot modify your own access."
            );
            return;
        }

        if (!isEditing) {
            if (
                !form.full_name.trim() ||
                !form.email.trim()
            ) {
                setFormError(
                    "Full name and email are required."
                );
                return;
            }

            if (
                form.password.length < 8 ||
                form.password.length > 128
            ) {
                setFormError(
                    "Password must contain 8 to 128 characters."
                );
                return;
            }

            if (
                form.password !== form.confirmPassword
            ) {
                setFormError("Passwords do not match.");
                return;
            }

            if (
                form.role === "admin" &&
                !window.confirm(
                    "Create an account with administrator permissions?"
                )
            ) {
                return;
            }
        }

        if (isEditing) {
            const accessChanged =
                selectedUser.role !== form.role ||
                selectedUser.is_active !== form.is_active;

            if (!accessChanged) {
                closeForm();
                return;
            }

            const confirmed = window.confirm(
                `Update access for ${selectedUser.full_name}? ` +
                "Existing login sessions will be revoked."
            );

            if (!confirmed) return;
        }

        setSaving(true);

        try {
            const url = isEditing
                ? `${API_URL}/${selectedUser.id}/access`
                : API_URL;

            const body = isEditing
                ? {
                    role: form.role,
                    is_active: form.is_active,
                }
                : {
                    full_name: form.full_name.trim(),
                    email: form.email.trim().toLowerCase(),
                    password: form.password,
                    role: form.role,
                };

            const response = await apiFetch(url, {
                method: isEditing ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
            });

            const data = await response.json();

            if (
                !response.ok ||
                !data.success ||
                !data.user
            ) {
                throw new Error(
                    data.message || "Unable to save user"
                );
            }

            // Update the table immediately
            setUsers((previous) => {
                if (isEditing) {
                    return previous.map((item) =>
                        item.id === data.user.id
                            ? data.user
                            : item
                    );
                }

                return [data.user, ...previous];
            });

            setSuccess(
                isEditing
                    ? "User access updated successfully."
                    : "User account created successfully."
            );

            closeForm();

            refreshUsers();

        } catch (error) {
            setFormError(error.message);
        } finally {
            setSaving(false);

            setForm((previous) => ({
                ...previous,
                password: "",
                confirmPassword: "",
            }));
        }
    };


    // Filter users
    const filteredUsers = users.filter((item) => {
        const search = searchTerm.trim().toLowerCase();

        const matchesSearch =
            item.full_name.toLowerCase().includes(search) ||
            item.email.toLowerCase().includes(search);

        const matchesRole =
            roleFilter === "all" ||
            item.role === roleFilter;

        const matchesStatus =
            statusFilter === "all" ||
            (
                statusFilter === "active" &&
                item.is_active
            ) ||
            (
                statusFilter === "inactive" &&
                !item.is_active
            );

        return (
            matchesSearch &&
            matchesRole &&
            matchesStatus
        );
    });

    const activeUsers = users.filter(
        (item) => item.is_active
    ).length;

    const adminUsers = users.filter(
        (item) => item.role === "admin"
    ).length;


    // Frontend permission protection
    if (!isAdmin) {
        return (
            <div className="um-page">
                <div className="um-error" role="alert">
                    <ShieldCheck size={22} />

                    Administrator access required.
                </div>
            </div>
        );
    }


    return (
        <div className="um-page">

            {/* Page header */}
            <header className="um-header">
                <div>
                    <h1>User Management</h1>

                    <p>
                        Manage user accounts and access permissions.
                    </p>
                </div>

                <div className="um-header-actions">
                    <button
                        type="button"
                        className="um-btn um-secondary"
                        onClick={refreshUsers}
                        disabled={
                            loading || saving || !!formMode
                        }
                    >
                        <RefreshCw size={17} />
                        Refresh
                    </button>

                    <button
                        type="button"
                        className="um-btn um-primary"
                        onClick={openAddForm}
                        disabled={
                            loading || saving || !!formMode
                        }
                    >
                        <UserPlus size={18} />
                        Add User
                    </button>
                </div>
            </header>


            {/* Summary cards */}
            <div className="um-stats">

                <div className="um-stat-card">
                    <div className="um-stat-icon">
                        <UsersRound size={23} />
                    </div>

                    <div>
                        <span>Total Users</span>
                        <strong>
                            {hasLoaded ? users.length : "—"}
                        </strong>
                    </div>
                </div>

                <div className="um-stat-card">
                    <div className="um-stat-icon">
                        <UserCheck size={23} />
                    </div>

                    <div>
                        <span>Active Accounts</span>
                        <strong>
                            {hasLoaded ? activeUsers : "—"}
                        </strong>
                    </div>
                </div>

                <div className="um-stat-card">
                    <div className="um-stat-icon">
                        <ShieldCheck size={23} />
                    </div>

                    <div>
                        <span>Administrators</span>
                        <strong>
                            {hasLoaded ? adminUsers : "—"}
                        </strong>
                    </div>
                </div>

            </div>


            {/* Success notification */}
            {success && (
                <div className="um-success" role="status">

                    <CheckCircle2 size={21} />

                    <span>{success}</span>

                </div>
            )}


            {/* Loading error */}
            {loadError && (
                <div className="um-error" role="alert">

                    <AlertCircle size={21} />

                    <div>
                        <strong>Unable to load users</strong>
                        <p>{loadError}</p>

                        {hasLoaded && (
                            <p>Showing previously loaded accounts.</p>
                        )}
                    </div>

                </div>
            )}


            {/* Create / Edit form */}
            {formMode && (
                <section className="um-panel um-form-panel">

                    <div className="um-panel-header">
                        <div>
                            <h2>
                                {formMode === "edit"
                                    ? "Edit User Access"
                                    : "Create User Account"}
                            </h2>

                            <p>
                                {formMode === "edit"
                                    ? selectedUser?.full_name
                                    : "Enter details for the new account."}
                            </p>
                        </div>

                        <button
                            type="button"
                            className="um-close"
                            aria-label="Close form"
                            onClick={closeForm}
                            disabled={saving}
                        >
                            <X size={22} />
                        </button>
                    </div>

                    {formError && (
                        <div className="um-error" role="alert">
                            <AlertCircle size={20} />
                            <span>{formError}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>

                        <fieldset disabled={saving}>

                            <div className="um-form-grid">

                                {formMode === "create" && (
                                    <>
                                        <label>
                                            Full Name

                                            <input
                                                type="text"
                                                required
                                                maxLength={100}
                                                value={form.full_name}
                                                onChange={(event) =>
                                                    setForm({
                                                        ...form,
                                                        full_name: event.target.value,
                                                    })
                                                }
                                            />
                                        </label>

                                        <label>
                                            Email Address

                                            <input
                                                type="email"
                                                required
                                                maxLength={254}
                                                value={form.email}
                                                onChange={(event) =>
                                                    setForm({
                                                        ...form,
                                                        email: event.target.value,
                                                    })
                                                }
                                            />
                                        </label>

                                        <label>
                                            Password

                                            <input
                                                type="password"
                                                required
                                                minLength={8}
                                                maxLength={128}
                                                autoComplete="new-password"
                                                placeholder="Minimum 8 characters"
                                                value={form.password}
                                                onChange={(event) =>
                                                    setForm({
                                                        ...form,
                                                        password: event.target.value,
                                                    })
                                                }
                                            />
                                        </label>

                                        <label>
                                            Confirm Password

                                            <input
                                                type="password"
                                                required
                                                maxLength={128}
                                                autoComplete="new-password"
                                                value={form.confirmPassword}
                                                onChange={(event) =>
                                                    setForm({
                                                        ...form,
                                                        confirmPassword:
                                                        event.target.value,
                                                    })
                                                }
                                            />
                                        </label>
                                    </>
                                )}

                                <label>
                                    User Role

                                    <select
                                        value={form.role}
                                        onChange={(event) =>
                                            setForm({
                                                ...form,
                                                role: event.target.value,
                                            })
                                        }
                                    >
                                        <option value="viewer">
                                            Viewer
                                        </option>

                                        <option value="admin">
                                            Admin
                                        </option>
                                    </select>
                                </label>

                                {formMode === "edit" && (
                                    <label>
                                        Account Status

                                        <select
                                            value={
                                                form.is_active
                                                    ? "active"
                                                    : "inactive"
                                            }
                                            onChange={(event) =>
                                                setForm({
                                                    ...form,
                                                    is_active:
                                                        event.target.value ===
                                                        "active",
                                                })
                                            }
                                        >
                                            <option value="active">
                                                Active
                                            </option>

                                            <option value="inactive">
                                                Inactive
                                            </option>
                                        </select>
                                    </label>
                                )}

                            </div>

                            {form.role === "admin" && (
                                <p className="um-warning">
                                    Admin accounts have permission to manage
                                    users and monitoring records.
                                </p>
                            )}

                            {formMode === "edit" && (
                                <p className="um-warning">
                                    Changing access will revoke the user's
                                    existing login sessions.
                                </p>
                            )}

                            <div className="um-form-actions">
                                <button
                                    type="button"
                                    className="um-btn um-secondary"
                                    onClick={closeForm}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="um-btn um-primary"
                                >
                                    {saving
                                        ? "Saving..."
                                        : formMode === "edit"
                                            ? "Save Changes"
                                            : "Create Account"}
                                </button>
                            </div>

                        </fieldset>
                    </form>

                </section>
            )}


            {/* User list */}
            <section className="um-panel">

                <div className="um-panel-header">
                    <h2>Registered Users</h2>
                </div>

                <div className="um-filters">

                    <div className="um-search">
                        <Search size={18} />

                        <input
                            type="search"
                            aria-label="Search users"
                            placeholder="Search name or email..."
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                        />
                    </div>

                    <select
                        aria-label="Filter by role"
                        value={roleFilter}
                        onChange={(event) =>
                            setRoleFilter(event.target.value)
                        }
                    >
                        <option value="all">All Roles</option>
                        <option value="admin">Admin</option>
                        <option value="viewer">Viewer</option>
                    </select>

                    <select
                        aria-label="Filter by status"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                    >
                        <option value="all">All Statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>

                    <button
                        type="button"
                        className="um-btn um-secondary"
                        onClick={() => {
                            setSearchTerm("");
                            setRoleFilter("all");
                            setStatusFilter("all");
                        }}
                    >
                        Clear
                    </button>

                </div>

                {hasLoaded && (
                    <p className="um-result-count">
                        Showing {filteredUsers.length} of{" "}
                        {users.length} users
                    </p>
                )}

                {loading && (
                    <p role="status" className="um-loading">
                        Loading users...
                    </p>
                )}

                {hasLoaded && (
                    <div className="um-table-wrapper">

                        <table className="um-table">

                            <thead>
                            <tr>
                                <th>User</th>
                                <th>Role</th>
                                <th>Status</th>
                                <th>Last Login</th>
                                <th>Actions</th>
                            </tr>
                            </thead>

                            <tbody>

                            {filteredUsers.map((item) => {
                                const isCurrentUser =
                                    item.id === user.id;

                                return (
                                    <tr key={item.id}>

                                        <td>
                                            <div className="um-user-info">

                                                <strong>
                                                    {item.full_name}
                                                </strong>

                                                <span>{item.email}</span>

                                            </div>
                                        </td>

                                        <td>
                        <span
                            className={
                                `um-badge um-role-${item.role}`
                            }
                        >
                          {item.role}
                        </span>
                                        </td>

                                        <td>
                        <span
                            className={
                                `um-badge ${
                                    item.is_active
                                        ? "um-active"
                                        : "um-inactive"
                                }`
                            }
                        >
                          {item.is_active
                              ? "Active"
                              : "Inactive"}
                        </span>
                                        </td>

                                        <td>
                                            {formatDate(item.last_login_at)}
                                        </td>

                                        <td>
                                            {isCurrentUser ? (
                                                <span className="um-current">
                            Current user
                          </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="um-edit-btn"
                                                    onClick={() =>
                                                        openEditForm(item)
                                                    }
                                                    disabled={
                                                        saving ||
                                                        loading ||
                                                        !!formMode
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                    Edit Access
                                                </button>
                                            )}
                                        </td>

                                    </tr>
                                );
                            })}

                            {filteredUsers.length === 0 && (
                                <tr>
                                    <td colSpan={5}>
                                        <div className="um-empty">
                                            <UsersRound size={32} />

                                            <h3>No matching users</h3>

                                            <p>
                                                Try changing your search or filters.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            )}

                            </tbody>

                        </table>

                    </div>
                )}

            </section>

        </div>
    );
}

export default Users;