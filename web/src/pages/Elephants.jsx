import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import "./Elephants.css";
import { apiFetch } from "../services/apiClient";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:5000/api/elephants";

const emptyForm = {
  name: "",
  tracking_code: "",
  status: "Active",
};

function Elephants({ onDataChanged }) {
  const [elephants, setElephants] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { isAdmin } = useAuth();

  const fetchElephants = async () => {
    try {
      const response = await apiFetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to load elephants");
      }

      const data = await response.json();
      setElephants(data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchElephants();
  }, []);

  const openAddForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setShowForm(true);
  };

  const openEditForm = (elephant) => {
    setForm({
      name: elephant.name,
      tracking_code: elephant.tracking_code,
      status: elephant.status,
    });

    setEditingId(elephant.id);
    setError("");
    setShowForm(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const url = editingId
        ? `${API_URL}/${editingId}`
        : API_URL;

      const response = await apiFetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Save failed");
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);

      await fetchElephants();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this elephant?"
    );

    if (!confirmed) return;

    setError("");

    try {
      const response = await apiFetch(`${API_URL}/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Delete failed");
      }

      await fetchElephants();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="elephants-page">
      <div className="elephants-header">
        <div>
          <h1>Elephant Management</h1>
          <p>Manage elephant tracking records</p>
        </div>

        {isAdmin && (
            <button
                className="add-elephant-btn"
                onClick={openAddForm}
            >
              <Plus size={18} />
              Add Elephant
            </button>
        )}
      </div>

      {error && (
        <p className="elephant-error" role="alert">
          {error}
        </p>
      )}

      <div className="elephants-table-wrapper">
        {loading ? (
          <p>Loading elephants...</p>
        ) : (
          <table className="elephants-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Tracking Code</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {elephants.length === 0 ? (
                <tr>
                  <td colSpan="5">No elephants found.</td>
                </tr>
              ) : (
                elephants.map((elephant) => (
                  <tr key={elephant.id}>
                    <td>{elephant.id}</td>
                    <td>{elephant.name}</td>
                    <td>{elephant.tracking_code}</td>
                    <td>
                      <span className={
                        elephant.status === "Active"
                          ? "status-active"
                          : "status-inactive"
                      }>
                        {elephant.status}
                      </span>
                    </td>
                    <td>
                      {isAdmin ? (
                          <div className="elephant-actions">

                            <button
                                aria-label={`Edit ${elephant.name}`}
                                onClick={() => openEditForm(elephant)}
                            >
                              <Pencil size={18} />
                            </button>

                            <button
                                className="delete-btn"
                                aria-label={`Delete ${elephant.name}`}
                                onClick={() => handleDelete(elephant.id)}
                            >
                              <Trash2 size={18} />
                            </button>

                          </div>
                      ) : (
                          <span>View only</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {showForm && isAdmin && (
        <div className="elephant-modal-overlay">
          <div className="elephant-modal">
            <div className="elephant-modal-header">
              <h2>
                {editingId ? "Edit Elephant" : "Add Elephant"}
              </h2>

              <button
                aria-label="Close"
                onClick={() => setShowForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="elephant-name">Elephant Name</label>
              <input
                id="elephant-name"
                required
                maxLength={100}
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
              />

              <label htmlFor="tracking-code">Tracking Code</label>
              <input
                id="tracking-code"
                required
                maxLength={50}
                value={form.tracking_code}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tracking_code: e.target.value,
                  })
                }
              />

              <label htmlFor="elephant-status">Status</label>
              <select
                id="elephant-status"
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value })
                }
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>

              <button
                type="submit"
                className="save-elephant-btn"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Elephant"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Elephants;
