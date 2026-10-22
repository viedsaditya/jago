import "dotenv/config";
import pg from "pg";
import fs from "fs";
import path from "path";

const { Client } = pg;

async function setupDatabase() {
  const host = process.env.PGHOST || "localhost";
  const port = parseInt(process.env.PGPORT || "5432", 10);
  const user = process.env.PGUSER || "postgres";
  const password = process.env.PGPASSWORD || "postgres";
  const targetDb = process.env.PGDATABASE || "sigo_db";

  console.log(`[Setup] Connecting to PostgreSQL at ${host}:${port} as user "${user}"...`);

  // 1. Connect to default 'postgres' database to check/create target database
  let client = new Client({
    host,
    port,
    user,
    password,
    database: "postgres",
  });

  try {
    await client.connect();
    console.log("[Setup] Connected to default postgres database.");

    // Check if database exists
    const checkDb = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [targetDb]
    );

    if (checkDb.rows.length === 0) {
      console.log(`[Setup] Database "${targetDb}" does not exist. Creating...`);
      await client.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`[Setup] Database "${targetDb}" created successfully!`);
    } else {
      console.log(`[Setup] Database "${targetDb}" already exists.`);
    }

    await client.end();
  } catch (err) {
    console.error("[Setup] Error connecting to PostgreSQL:", err.message);
    if (client) await client.end().catch(() => {});
    return false;
  }

  // 2. Connect to the target database and execute schema.sql
  console.log(`[Setup] Connecting to target database "${targetDb}" to initialize tables...`);
  const targetClient = new Client({
    host,
    port,
    user,
    password,
    database: targetDb,
  });

  try {
    await targetClient.connect();
    console.log(`[Setup] Connected to "${targetDb}".`);

    const schemaPath = path.join(process.cwd(), "scripts", "schema.sql");
    const schemaSql = fs.readFileSync(schemaPath, "utf-8");

    await targetClient.query(schemaSql);
    console.log(`[Setup] Schema successfully executed! Table "cargo_invoices" and "cargo_sync_logs" are ready.`);

    await targetClient.end();
    return true;
  } catch (err) {
    console.error("[Setup] Error initializing tables in target database:", err.message);
    if (targetClient) await targetClient.end().catch(() => {});
    return false;
  }
}

setupDatabase().then((success) => {
  if (success) {
    console.log("\n[Setup] PostgreSQL database setup complete!");
    process.exit(0);
  } else {
    console.log("\n[Setup] Setup failed. Please check your PostgreSQL password in .env");
    process.exit(1);
  }
});
