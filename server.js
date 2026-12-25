require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const { initDatabase, getDb } = require("./db");
const authRoutes = require("./routes/auth");
const progressRoutes = require("./routes/progress");
const contentRoutes = require("./routes/content");
const notesRoutes = require("./routes/notes");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

if (!process.env.JWT_SECRET && process.env.NODE_ENV === "production") {
  console.error("FATAL: JWT_SECRET must be set in .env when running in production.");
  process.exit(1);
}

// Security headers (allow gstatic Tailwind script + inline UI scripts/styles)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://www.gstatic.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"]
      }
    }
  })
);

// Optional CORS support when CORS_ORIGIN is configured
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

if (allowedOrigins.length > 0) {
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    next();
  });
}

// Rate limit auth endpoints against brute-force attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many auth requests. Please wait a few minutes and try again." }
});

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Health check
app.get("/api/health", async (_req, res) => {
  try {
    const db = getDb();
    const ok = await db.ping();
    const counts = await db.getContentCounts();
    return res.json({
      status: ok ? "ok" : "degraded",
      database: ok ? "connected" : "disconnected",
      driver: db.driver,
      content: counts,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(503).json({
      status: "degraded",
      database: "disconnected",
      error: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

// API Routes
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/content", contentRoutes);
app.use("/api/notes", notesRoutes);

// 404 handler for unknown API routes
app.use("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Serve static frontend
app.use(express.static(path.join(__dirname, "public")));

// Fallback to SPA index.html for non-API routes
app.get("*", (_req, res) => {
  return res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({ error: "Internal server error." });
});

async function start() {
  try {
    const db = await initDatabase();
    app.listen(PORT, () => {
      console.log(`MPSC Prep Hub (${db.driver}) running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Server startup failed:", err.message);
    process.exit(1);
  }
}

start();
