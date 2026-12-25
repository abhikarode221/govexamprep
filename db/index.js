const fs = require("fs");
const path = require("path");
const { createMongoAdapter } = require("./mongodb");

function loadSqliteAdapter(dbFilePath) {
  const { createSqliteAdapter } = require("./sqlite");
  return createSqliteAdapter(dbFilePath);
}

const SEED_PATH = path.join(__dirname, "..", "data", "seed-content.json");

let activeAdapter = null;

function loadSeedData() {
  if (!fs.existsSync(SEED_PATH)) {
    throw new Error(`Seed file not found at ${SEED_PATH}`);
  }
  return JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
}

async function initDatabase({ forceSeed = false } = {}) {
  if (activeAdapter) return activeAdapter;

  const requestedDriver = String(process.env.DB_DRIVER || "auto").toLowerCase();
  const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/mpsc_prep_hub";
  const sqlitePath = process.env.SQLITE_PATH || path.join(__dirname, "..", "data", "mpsc_prep_hub.sqlite");

  if (requestedDriver === "mongodb") {
    activeAdapter = await createMongoAdapter(mongoUri, { connectTimeoutMs: 6000 });
    console.log("Database connected (MongoDB):", activeAdapter.info);
  } else if (requestedDriver === "sqlite") {
    activeAdapter = loadSqliteAdapter(sqlitePath);
    console.log("Database connected (SQLite):", activeAdapter.info);
  } else {
    // "auto": prefer MongoDB if reachable quickly, otherwise fall back cleanly to built-in SQLite
    const autoTimeout = mongoUri.startsWith("mongodb+srv://") ? 6000 : 1800;
    try {
      activeAdapter = await createMongoAdapter(mongoUri, { connectTimeoutMs: autoTimeout });
      console.log("Database connected (MongoDB):", activeAdapter.info);
    } catch (err) {
      console.warn("MongoDB unavailable (" + err.message.split("\n")[0] + "). Falling back to built-in SQLite.");
      activeAdapter = loadSqliteAdapter(sqlitePath);
      console.log("Database connected (SQLite):", activeAdapter.info);
    }
  }

  const seed = loadSeedData();
  const seedResult = await activeAdapter.seedContent(seed, { force: forceSeed });
  if (seedResult.seeded) {
    console.log("Seeded study content:", seedResult.counts);
  }

  return activeAdapter;
}

function getDb() {
  if (!activeAdapter) {
    throw new Error("Database has not been initialized. Call initDatabase() first.");
  }
  return activeAdapter;
}

module.exports = {
  initDatabase,
  getDb,
  loadSeedData
};
