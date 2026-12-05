import "dotenv/config";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const connectionString =
  process.env.DATABASE_URL ||
  `postgresql://${process.env.PGUSER || "postgres"}:${process.env.PGPASSWORD || "postgres"}@${process.env.PGHOST || "localhost"}:${process.env.PGPORT || "5432"}/${process.env.PGDATABASE || "sigo_db"}?schema=public`;

const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

async function seedAdmin() {
  const username = (process.env.DEFAULT_ADMIN_USERNAME || "admin").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "admin123";
  const name = process.env.DEFAULT_ADMIN_NAME || "Administrator";

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    console.log(`[Seed] User "${username}" already exists (role: ${existing.role}). Skipping.`);
    return;
  }

  const created = await prisma.user.create({
    data: {
      username,
      name,
      password_hash: hashPassword(password),
      role: "ADMIN",
      is_active: true,
    },
  });

  console.log(`[Seed] Admin user created successfully:`);
  console.log(`  Username : ${created.username}`);
  console.log(`  Name     : ${created.name}`);
  console.log(`  Role     : ${created.role}`);
}

seedAdmin()
  .catch((err) => {
    console.error("[Seed] Failed to seed admin user:", err.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
    await pool.end().catch(() => {});
  });
