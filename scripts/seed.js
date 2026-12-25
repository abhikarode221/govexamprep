require("dotenv").config();
const { initDatabase } = require("../db");

async function main() {
  const force = process.argv.includes("--force");
  const db = await initDatabase({ forceSeed: force });
  const counts = await db.getContentCounts();
  console.log(`Seed complete (${db.driver}):`, counts);
  await db.close();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
