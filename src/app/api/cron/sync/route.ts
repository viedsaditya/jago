import { NextRequest, NextResponse } from "next/server";
import { syncOracleToPostgres } from "@/lib/sync-service";

export async function GET(req: NextRequest) {
  return handleCronTrigger(req);
}

export async function POST(req: NextRequest) {
  return handleCronTrigger(req);
}

async function handleCronTrigger(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    console.log("[API/cron/sync] Cron endpoint triggered.");
    const result = await syncOracleToPostgres({
      triggerType: "WEBHOOK",
      limit,
      startDate,
      endDate
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[API/cron/sync] Error:", msg);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
