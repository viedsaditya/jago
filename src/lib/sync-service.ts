import { fetchAllOracleInvoices, OracleFetchOptions } from "@/lib/oracle";
import { insertInvoices, logSyncResult, initPostgresTable } from "@/lib/postgres";
import { SyncResult } from "@/types/invoice";

let isSyncRunning = false;

export interface SyncOptions extends OracleFetchOptions {
  triggerType?: "MANUAL" | "CRON" | "WEBHOOK";
}

/**
 * Synchronizes data from Oracle ACC_BIL_INV (primary via LEFT JOIN INV_NEW_TAB) into PostgreSQL cargo_invoices.
 * - Excludes VOID invoices: FLG_VOID = 'Y' tidak dimasukan ke database JAGO
 * - Standard Invoices: FLG_CRE_NOTE = 'N' AND FLG_VOID <> 'Y'
 * - Credit Notes: FLG_CRE_NOTE = 'Y' AND FLG_VOID <> 'Y'
 *   - Menghasilkan Row 1: Invoice Standard asli
 *   - Menghasilkan Row 2: Credit Note (CN) jika FLG_EBS != 'N' (Jika FLG_EBS = 'N' hanya dibuat invoice standard saja)
 * - Inserts into PostgreSQL with ON CONFLICT (no_invoice) DO NOTHING and status = 'N'
 */
export async function syncOracleToPostgres(options?: SyncOptions): Promise<SyncResult> {
  if (isSyncRunning) {
    throw new Error("A sync operation is already currently in progress. Please wait.");
  }

  isSyncRunning = true;
  const startTime = Date.now();
  const triggerType = options?.triggerType || "MANUAL";

  try {
    console.log(`[SyncService] Starting sync (${triggerType})...`);

    // Ensure Postgres table and schema are initialized
    await initPostgresTable();

    // 1. Fetch both Standard and Credit Note invoices from Oracle
    const { standard, creditNotes, all } = await fetchAllOracleInvoices({
      startDate: options?.startDate,
      endDate: options?.endDate,
      standardStartDate: options?.standardStartDate,
      standardEndDate: options?.standardEndDate,
      creditNoteStartDate: options?.creditNoteStartDate,
      creditNoteEndDate: options?.creditNoteEndDate,
      limit: options?.limit
    });

    console.log(
      `[SyncService] Fetched ${all.length} invoices from Oracle (${standard.length} standard, ${creditNotes.length} credit notes)`
    );

    // 2. Insert into PostgreSQL with ON CONFLICT DO NOTHING
    const { insertedCount, skippedCount } = await insertInvoices(all);

    const durationMs = Date.now() - startTime;
    console.log(
      `[SyncService] Finished sync in ${durationMs}ms: ${insertedCount} inserted, ${skippedCount} skipped (already exists)`
    );

    // 3. Log result in PostgreSQL
    await logSyncResult({
      triggerType,
      totalFetched: all.length,
      standardCount: standard.length,
      creditNoteCount: creditNotes.length,
      insertedCount,
      skippedCount,
      durationMs,
      status: "SUCCESS"
    });

    return {
      success: true,
      timestamp: new Date().toISOString(),
      durationMs,
      totalFetched: all.length,
      standardCount: standard.length,
      creditNoteCount: creditNotes.length,
      insertedCount,
      skippedCount
    };
  } catch (error: unknown) {
    const durationMs = Date.now() - startTime;
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[SyncService] Sync failed:", msg);

    // Attempt to log failure
    await logSyncResult({
      triggerType,
      totalFetched: 0,
      standardCount: 0,
      creditNoteCount: 0,
      insertedCount: 0,
      skippedCount: 0,
      durationMs,
      status: "FAILED",
      errorMessage: msg
    }).catch(() => {});

    return {
      success: false,
      timestamp: new Date().toISOString(),
      durationMs,
      totalFetched: 0,
      standardCount: 0,
      creditNoteCount: 0,
      insertedCount: 0,
      skippedCount: 0,
      errors: [msg]
    };
  } finally {
    isSyncRunning = false;
  }
}

export function isSyncInProgress(): boolean {
  return isSyncRunning;
}
