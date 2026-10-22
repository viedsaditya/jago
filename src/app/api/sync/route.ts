import { NextRequest, NextResponse } from "next/server";
import { syncOracleToPostgres, isSyncInProgress } from "@/lib/sync-service";
import { getCronStats } from "@/lib/cron";

export async function GET() {
  const cronStats = getCronStats();
  const syncing = isSyncInProgress();

  return NextResponse.json({
    syncInProgress: syncing,
    cron: cronStats
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const {
      startDate,
      endDate,
      standardStartDate,
      standardEndDate,
      creditNoteStartDate,
      creditNoteEndDate,
      limit,
    } = body;

    const result = await syncOracleToPostgres({
      triggerType: "MANUAL",
      startDate,
      endDate,
      standardStartDate,
      standardEndDate,
      creditNoteStartDate,
      creditNoteEndDate,
      limit: limit ? parseInt(limit, 10) : undefined,
    });

    if (!result.success) {
      return NextResponse.json(result, { status: 500 });
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
