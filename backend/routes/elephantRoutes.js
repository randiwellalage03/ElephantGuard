const express = require("express");
const pool = require("../config/db");

const router = express.Router();

const validStatuses = ["Active", "Inactive"];

// GET all elephants
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM elephants ORDER BY id ASC"
    );

    res.json(result.rows);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      error: "Failed to fetch elephants",
    });
  }
});

// CREATE elephant
router.post("/", async (req, res) => {
  try {
    const { name, tracking_code, status = "Active" } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof tracking_code !== "string" ||
      !tracking_code.trim() ||
      !validStatuses.includes(status)
    ) {
      return res.status(400).json({
        error: "Valid name, tracking code and status are required",
      });
    }

    const result = await pool.query(
      `INSERT INTO elephants (name, tracking_code, status)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), tracking_code.trim(), status]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        error: "Tracking code already exists",
      });
    }

    console.error(error.message);
    res.status(500).json({
      error: "Failed to create elephant",
    });
  }
});

// UPDATE elephant
router.put("/:id", async (req, res) => {
  try {
    const { name, tracking_code, status } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof tracking_code !== "string" ||
      !tracking_code.trim() ||
      !validStatuses.includes(status)
    ) {
      return res.status(400).json({
        error: "Valid name, tracking code and status are required",
      });
    }

    const result = await pool.query(
      `UPDATE elephants
       SET name = $1, tracking_code = $2, status = $3
       WHERE id = $4
       RETURNING *`,
      [name.trim(), tracking_code.trim(), status, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Elephant not found",
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        error: "Tracking code already exists",
      });
    }

    console.error(error.message);
    res.status(500).json({
      error: "Failed to update elephant",
    });
  }
});

// DELETE elephant
router.delete("/:id", async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM elephants WHERE id = $1 RETURNING id",
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Elephant not found",
      });
    }

    res.json({
      message: "Elephant deleted successfully",
    });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(409).json({
        error: "This elephant has related records and cannot be deleted",
      });
    }

    console.error(error.message);
    res.status(500).json({
      error: "Failed to delete elephant",
    });
  }
});

module.exports = router;
