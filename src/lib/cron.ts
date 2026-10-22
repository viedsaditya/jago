import fs from "fs";
import path from "path";
import cron, { ScheduledTask } from "node-cron";
import { syncOracleToPostgres } from "@/lib/sync-service";
import { SyncResult, CronDateConfig, CronStats } from "@/types/invoice";

let scheduledTask: ScheduledTask | null = null;
let lastSyncResult: SyncResult | null = null;
let lastRunAt: Date | null = null;
let runCount = 0;

const CONFIG_FILE = path.join(process.cwd(), "config", "cron-config.json");

const DEFAULT_CONFIG: CronDateConfig = {
  schedule: process.env.SYNC_CRON_SCHEDULE || "*/5 * * * *",
  limit: parseInt(process.env.CRON_SYNC_LIMIT || "500", 10),
  standardMode: "TODAY",
  standardStartDate: undefined,
  standardEndDate: undefined,
  creditNoteMode: "CURRENT_MONTH",
  creditNoteStartDate: undefined,
  creditNoteEndDate: undefined,
};

let currentConfig: CronDateConfig = loadConfigFromFile();

function loadConfigFromFile(): CronDateConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn("[Cron] Failed to read cron-config.json, using defaults:", err);
  }
  return { ...DEFAULT_CONFIG };
}

function saveConfigToFile(cfg: CronDateConfig) {
  try {
    const dir = path.dirname(CONFIG_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf-8");
  } catch (err) {
    console.error("[Cron] Failed to write cron-config.json:", err);
  }
}

export function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDaysAgoString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getPreviousMonthRange(): { start: string; end: string } {
  const now = new Date();
  const prevMonthFirst = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthLast = new Date(now.getFullYear(), now.getMonth(), 0);

  const fY = prevMonthFirst.getFullYear();
  const fM = String(prevMonthFirst.getMonth() + 1).padStart(2, "0");
  const fD = String(prevMonthFirst.getDate()).padStart(2, "0");

  const lY = prevMonthLast.getFullYear();
  const lM = String(prevMonthLast.getMonth() + 1).padStart(2, "0");
  const lD = String(prevMonthLast.getDate()).padStart(2, "0");

  return {
    start: `${fY}-${fM}-${fD}`,
    end: `${lY}-${lM}-${lD}`,
  };
}

export function getCurrentMonthStart(): string {
  const now = new Date();
  const fY = now.getFullYear();
  const fM = String(now.getMonth() + 1).padStart(2, "0");
  return `${fY}-${fM}-01`;
}

/**
 * Resolves dates dynamically based on preset or custom date ranges
 */
export function resolveCronExecutionOptions(config: CronDateConfig): {
  standardStartDate?: string;
  standardEndDate?: string;
  creditNoteStartDate?: string;
  creditNoteEndDate?: string;
  limit: number;
} {
  let standardStartDate = config.standardStartDate;
  let standardEndDate = config.standardEndDate;

  if (config.standardMode === "TODAY") {
    // Empty means Oracle defaults to TRUNC(SYSDATE)
    standardStartDate = undefined;
    standardEndDate = undefined;
  } else if (config.standardMode === "YESTERDAY") {
    const y = getYesterdayString();
    standardStartDate = y;
    standardEndDate = y;
  } else if (config.standardMode === "LAST_7_DAYS") {
    standardStartDate = getDaysAgoString(7);
    standardEndDate = getTodayString();
  } else if (config.standardMode === "CUSTOM") {
    standardStartDate = config.standardStartDate;
    standardEndDate = config.standardEndDate;
  }

  let creditNoteStartDate = config.creditNoteStartDate;
  let creditNoteEndDate = config.creditNoteEndDate;

  if (config.creditNoteMode === "CURRENT_MONTH") {
    // Empty means Oracle defaults to TRUNC(SYSDATE, 'MM')
    creditNoteStartDate = undefined;
    creditNoteEndDate = undefined;
  } else if (config.creditNoteMode === "PREVIOUS_MONTH") {
    const prev = getPreviousMonthRange();
    creditNoteStartDate = prev.start;
    creditNoteEndDate = prev.end;
  } else if (config.creditNoteMode === "TODAY") {
    creditNoteStartDate = getTodayString();
    creditNoteEndDate = getTodayString();
  } else if (config.creditNoteMode === "LAST_7_DAYS") {
    creditNoteStartDate = getDaysAgoString(7);
    creditNoteEndDate = getTodayString();
  } else if (config.creditNoteMode === "CUSTOM") {
    creditNoteStartDate = config.creditNoteStartDate;
    creditNoteEndDate = config.creditNoteEndDate;
  }

  return {
    standardStartDate,
    standardEndDate,
    creditNoteStartDate,
    creditNoteEndDate,
    limit: config.limit || 500,
  };
}

export function getCronSchedule(): string {
  return currentConfig.schedule || process.env.SYNC_CRON_SCHEDULE || "*/5 * * * *";
}

export function isCronActive(): boolean {
  return scheduledTask !== null;
}

export function getCronConfig(): CronDateConfig {
  return { ...currentConfig };
}

export function getCronStats(): CronStats {
  return {
    isActive: isCronActive(),
    schedule: getCronSchedule(),
    lastRunAt: lastRunAt?.toISOString() || null,
    runCount,
    lastResult: lastSyncResult,
    config: getCronConfig(),
  };
}

export function updateCronConfig(updates: Partial<CronDateConfig>): {
  success: boolean;
  config: CronDateConfig;
  message: string;
} {
  const previousSchedule = currentConfig.schedule;
  currentConfig = {
    ...currentConfig,
    ...updates,
  };
  saveConfigToFile(currentConfig);

  // If schedule expression changed and cron is currently active, restart task
  if (updates.schedule && updates.schedule !== previousSchedule && scheduledTask) {
    stopCronJob();
    startCronJob();
  }

  return {
    success: true,
    config: currentConfig,
    message: "Konfigurasi tanggal dan jadwal cron berhasil disimpan.",
  };
}

/**
 * Initializes and starts the background cronjob
 */
export function startCronJob(): { success: boolean; message: string; schedule: string } {
  const schedule = getCronSchedule();

  if (scheduledTask) {
    return {
      success: true,
      message: "Cronjob is already running",
      schedule,
    };
  }

  if (!cron.validate(schedule)) {
    console.error(`[Cron] Invalid cron expression: "${schedule}"`);
    return {
      success: false,
      message: `Invalid cron expression: "${schedule}"`,
      schedule,
    };
  }

  console.log(`[Cron] Starting automated sync cronjob with schedule: "${schedule}"`);

  scheduledTask = cron.schedule(schedule, async () => {
    console.log(`[Cron] Triggered automated sync at ${new Date().toISOString()}`);
    runCount++;
    lastRunAt = new Date();

    try {
      const options = resolveCronExecutionOptions(currentConfig);
      console.log("[Cron] Running with options:", options);
      const res = await syncOracleToPostgres({
        triggerType: "CRON",
        ...options,
      });
      lastSyncResult = res;
      console.log(`[Cron] Automated sync finished. Inserted: ${res.insertedCount}, Skipped: ${res.skippedCount}`);
    } catch (err) {
      console.error("[Cron] Error running automated sync:", err);
    }
  });

  return {
    success: true,
    message: "Cronjob successfully started",
    schedule,
  };
}

/**
 * Stops the running cronjob
 */
export function stopCronJob(): { success: boolean; message: string } {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.log("[Cron] Stopped automated sync cronjob");
    return { success: true, message: "Cronjob stopped" };
  }
  return { success: false, message: "No active cronjob to stop" };
}

/**
 * Run a sync immediately using the currently active cron settings
 */
export async function executeCurrentCronSync(): Promise<SyncResult> {
  const options = resolveCronExecutionOptions(currentConfig);
  runCount++;
  lastRunAt = new Date();

  console.log("[Cron] Manual trigger of current cron settings with options:", options);
  const res = await syncOracleToPostgres({
    triggerType: "MANUAL",
    ...options,
  });
  lastSyncResult = res;
  return res;
}
