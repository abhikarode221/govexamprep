const express = require("express");
const bcrypt = require("bcryptjs");
const { getDb } = require("../db");
const { signToken, setAuthCookie, clearAuthCookie, requireAuth } = require("../middleware/auth");

const router = express.Router();

const VALID_EXAMS = new Set(["rajyaseva2027", "rajyaseva2026", "combine"]);

function safeUserResponse(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || "student",
    bio: user.bio || "",
    targetExam: user.targetExam,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt
  };
}

// POST /api/auth/signup
router.post("/signup", async (req, res) => {
  try {
    const db = getDb();
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const targetExam = VALID_EXAMS.has(req.body?.targetExam)
      ? req.body.targetExam
      : "rajyaseva2027";

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: "Full name must be between 2 and 80 characters." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters long." });
    }

    const existing = await db.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.createUser({ name, email, passwordHash, targetExam });
    const progress = await db.getOrCreateProgress(user.id, targetExam);

    const token = signToken(user.id);
    setAuthCookie(res, token);

    return res.status(201).json({
      message: "Account created successfully!",
      token,
      user: safeUserResponse(user),
      progress
    });
  } catch (err) {
    if (err.code === 11000 || String(err.message).includes("UNIQUE")) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    console.error("Signup error:", err);
    return res.status(500).json({ error: "Unable to create account right now. Please try again." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const db = getDb();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await db.findUserByEmail(email, { includeSecret: true });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const updated = await db.updateUser(user.id, { lastLoginAt: new Date() });
    const progress = await db.getOrCreateProgress(user.id, updated.targetExam);

    const token = signToken(user.id);
    setAuthCookie(res, token);

    return res.json({
      message: "Logged in successfully!",
      token,
      user: safeUserResponse(updated),
      progress
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Unable to log in right now. Please try again." });
  }
});

// POST /api/auth/logout
router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  return res.json({ message: "Logged out successfully." });
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  return res.json({ user: safeUserResponse(req.user) });
});

// PUT /api/auth/profile
router.put("/profile", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const patch = {};
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2 || name.length > 80) {
        return res.status(400).json({ error: "Full name must be between 2 and 80 characters." });
      }
      patch.name = name;
    }
    if (req.body?.targetExam !== undefined) {
      if (!VALID_EXAMS.has(req.body.targetExam)) {
        return res.status(400).json({ error: "Invalid target exam selection." });
      }
      patch.targetExam = req.body.targetExam;
    }
    if (req.body?.bio !== undefined) {
      patch.bio = String(req.body.bio).trim().slice(0, 280);
    }

    const updated = await db.updateUser(req.user.id, patch);
    if (patch.targetExam) {
      await db.updateProgress(req.user.id, { targetExam: patch.targetExam });
    }
    return res.json({ message: "Profile updated.", user: safeUserResponse(updated) });
  } catch (err) {
    console.error("Profile update error:", err);
    return res.status(500).json({ error: "Unable to update profile." });
  }
});

// PUT /api/auth/password
router.put("/password", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current password and new password are required." });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters long." });
    }

    const userWithSecret = await db.findUserById(req.user.id, { includeSecret: true });
    if (!userWithSecret) {
      return res.status(404).json({ error: "Account not found." });
    }

    const isMatch = await bcrypt.compare(currentPassword, userWithSecret.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateUser(req.user.id, { passwordHash });

    return res.json({ message: "Password updated successfully." });
  } catch (err) {
    console.error("Password update error:", err);
    return res.status(500).json({ error: "Unable to change password." });
  }
});

// DELETE /api/auth/account
router.delete("/account", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    await db.deleteUser(req.user.id);
    clearAuthCookie(res);
    return res.json({ message: "Account and synced data deleted permanently." });
  } catch (err) {
    console.error("Delete account error:", err);
    return res.status(500).json({ error: "Unable to delete account." });
  }
});

module.exports = router;
