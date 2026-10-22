import { NextResponse } from "next/server";
import { testOracleConnection } from "@/lib/oracle";
import { testPostgresConnection } from "@/lib/postgres";
import { getCronStats } from "@/lib/cron";

export async function GET() {
  const [oracleResult, postgresResult] = await Promise.allSettled([
    testOracleConnection(),
    testPostgresConnection()
  ]);

  const oracle = oracleResult.status === "fulfilled"
    ? oracleResult.value
    : { success: false, message: oracleResult.reason?.message || "Failed to test Oracle" };

  const postgres = postgresResult.status === "fulfilled"
    ? postgresResult.value
    : { success: false, message: postgresResult.reason?.message || "Failed to test Postgres" };

  const cron = getCronStats();

  return NextResponse.json({
    oracle,
    postgres,
    cron,
    timestamp: new Date().toISOString()
  });
}
