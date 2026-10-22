import { NextRequest, NextResponse } from "next/server";
import {
  getCronStats,
  getCronConfig,
  updateCronConfig,
  startCronJob,
  stopCronJob,
  executeCurrentCronSync,
} from "@/lib/cron";

export async function GET() {
  const stats = getCronStats();
  const config = getCronConfig();
  return NextResponse.json({
    success: true,
    stats,
    config,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, config, active, runNow } = body;

    // 1. If user requested to execute sync immediately with current or provided settings
    if (runNow || action === "RUN_NOW") {
      if (config) {
        updateCronConfig(config);
      }
      const syncRes = await executeCurrentCronSync();
      return NextResponse.json({
        success: true,
        message: "Sinkronisasi berhasil dijalankan dengan konfigurasi tanggal terpilih",
        syncResult: syncRes,
        stats: getCronStats(),
      });
    }

    // 2. If user wants to start or stop the cronjob
    if (typeof active === "boolean") {
      if (active) {
        startCronJob();
      } else {
        stopCronJob();
      }
    }

    // 3. If user passed config updates (modes, custom dates, schedule, limit)
    let updateMsg = "Pengaturan berhasil diperbarui";
    if (config) {
      const res = updateCronConfig(config);
      updateMsg = res.message;
    }

    return NextResponse.json({
      success: true,
      message: updateMsg,
      stats: getCronStats(),
      config: getCronConfig(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[API/cron] Error:", msg);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
