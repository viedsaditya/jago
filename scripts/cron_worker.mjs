import "dotenv/config";
import fs from "fs";
import path from "path";
import cron from "node-cron";
import oracledb from "oracledb";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const CONFIG_FILE = path.join(process.cwd(), "config", "cron-config.json");

const connectionString =
  process.env.DATABASE_URL ||
  `postgresql://${process.env.PGUSER || "postgres"}:${process.env.PGPASSWORD || "postgres"}@${process.env.PGHOST || "localhost"}:${process.env.PGPORT || "5432"}/${process.env.PGDATABASE || "sigo_db"}?schema=public`;

const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

console.log("====================================================");
console.log("      JAGO: AUTOMATED ORACLE -> POSTGRES WORKER     ");
console.log("                (POWERED BY PRISMA ORM)             ");
console.log("====================================================");

const schedule = process.env.SYNC_CRON_SCHEDULE || "*/5 * * * *";
const oracleLibDir = process.env.ORACLE_CLIENT_LIB_DIR || "/opt/oracle/instantclient_23_3";

try {
  oracledb.initOracleClient({ libDir: oracleLibDir });
  console.log(`[Worker] Initialized Oracle client from ${oracleLibDir}`);
} catch (e) {
  console.log("[Worker] Oracle client note:", e.message);
}

async function runSync(trigger = "CRON_WORKER") {
  const startTime = Date.now();
  console.log(`\n[${new Date().toISOString()}] Starting sync (${trigger})...`);
  let oracleConn;

  try {
    // 1. Connect to Oracle
    oracleConn = await oracledb.getConnection({
      user: process.env.ORACLE_USER || "cgk3",
      password: process.env.ORACLE_PASSWORD || "cgk3",
      connectString: process.env.ORACLE_CONNECT_STRING || "192.168.4.71:1521/cosdbcgk",
    });

    // Read UI configuration if available
    let cfg = {};
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
      }
    } catch (e) {}

    let stdWhereDate = "a.DAT_INV >= TRUNC(SYSDATE) AND a.DAT_INV < TRUNC(SYSDATE) + 1";
    const stdBinds = {};
    if (cfg.standardMode === "CUSTOM" && cfg.standardStartDate) {
      stdWhereDate = "a.DAT_INV >= TO_DATE(:stdStart, 'YYYY-MM-DD') AND a.DAT_INV < TO_DATE(:stdEnd, 'YYYY-MM-DD') + 1";
      stdBinds.stdStart = cfg.standardStartDate;
      stdBinds.stdEnd = cfg.standardEndDate || cfg.standardStartDate;
    } else if (cfg.standardMode === "YESTERDAY") {
      stdWhereDate = "a.DAT_INV >= TRUNC(SYSDATE) - 1 AND a.DAT_INV < TRUNC(SYSDATE)";
    } else if (cfg.standardMode === "LAST_7_DAYS") {
      stdWhereDate = "a.DAT_INV >= TRUNC(SYSDATE) - 7 AND a.DAT_INV < TRUNC(SYSDATE) + 1";
    }

    let cnWhereDate = "a.DAT_INV >= TRUNC(SYSDATE, 'MM') AND a.DAT_INV < TRUNC(SYSDATE) + 1";
    const cnBinds = {};
    if (cfg.creditNoteMode === "CUSTOM" && cfg.creditNoteStartDate) {
      cnWhereDate = "a.DAT_INV >= TO_DATE(:cnStart, 'YYYY-MM-DD') AND a.DAT_INV < TO_DATE(:cnEnd, 'YYYY-MM-DD') + 1";
      cnBinds.cnStart = cfg.creditNoteStartDate;
      cnBinds.cnEnd = cfg.creditNoteEndDate || cfg.creditNoteStartDate;
    } else if (cfg.creditNoteMode === "TODAY") {
      cnWhereDate = "a.DAT_INV >= TRUNC(SYSDATE) AND a.DAT_INV < TRUNC(SYSDATE) + 1";
    } else if (cfg.creditNoteMode === "PREVIOUS_MONTH") {
      cnWhereDate = "a.DAT_INV >= TRUNC(ADD_MONTHS(SYSDATE, -1), 'MM') AND a.DAT_INV < TRUNC(SYSDATE, 'MM')";
    }

    const rowLimit = cfg.limit || 500;
    const rownumClause = rowLimit ? `AND ROWNUM <= ${rowLimit}` : "";

    console.log(`[Worker] Standard Date Mode: ${cfg.standardMode || "TODAY"}`);
    console.log(`[Worker] Credit Note Date Mode: ${cfg.creditNoteMode || "CURRENT_MONTH"}`);

    // 2. Fetch Standard Invoices
    const stdSql = `
      SELECT 
        COALESCE(b.INV_NBR, a.COD_INV) AS NO_INVOICE,
        TO_CHAR(COALESCE(a.DAT_INV, b.INV_DATE), 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z' AS TANGGAL,
        COALESCE(b.AWB_NBR, CASE WHEN a.COD_AWB_PFX IS NOT NULL AND a.COD_AWB_NUM IS NOT NULL THEN a.COD_AWB_PFX || a.COD_AWB_NUM ELSE NULL END) AS SMU,
        COALESCE(a.COD_CAR, b.COD_CAR) AS KDAIRLINE,
        COALESCE(
          b.FLT_NBR, 
          (SELECT MAX(r.COD_SHP_CAR || r.COD_SHP_FLT) 
           FROM AWB_SHP_ARR r 
           WHERE r.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
             AND r.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4))),
          s.COD_FLT_CAR_OUT || s.COD_FLT_NUM_OUT
        ) AS FLIGHT_NUMBER,
        COALESCE(b.INL_DOM, a.FLG_DOM_ITL) AS DOM_INT,
        COALESCE(b.IN_OUT, a.FLG_IMP_EXP) AS INC_OUT,
        COALESCE(b.ORI, m.COD_ORI) AS ASAL,
        COALESCE(b.DES, m.COD_FDS) AS TUJUAN,
        COALESCE(b.NOG, REPLACE(s.DES_NOG, ',', '')) AS JENIS_KARGO,
        0 AS TARIF_KARGO,
        COALESCE(b.PCS, 0) AS KOLI,
        COALESCE(b.CWT, a.QTY_CHG_WGT, 0) AS BERAT,
        b.VOL AS VOLUME,
        COALESCE(b.AMT_UNIT, 0) AS JML_HARI,
        COALESCE(b.JASAGUDANG, 0) + COALESCE(b.CGO_HNDL, 0) AS CARGO_CHG,
        0 AS KADE,
        COALESCE(b.NET_AMT_IDR, a.AMT_NET, 0) AS RAW_NET_AMOUNT_IDR,
        COALESCE(b.AMT_TOTAL, a.AMT_TOTAL, 0) AS RAW_AMOUNT_TOTAL,
        0 AS PJT_HANDLING_FEE,
        COALESCE(b.RUSH_FEE, 0) AS RUSH_HANDLING_FEE,
        COALESCE(b.JASAGUDRUS, 0) AS RUSH_SERVICE_FEE,
        0 AS TRANSHIPMENT_FEE,
        0 AS ADMINISTRATION_FEE,
        COALESCE(b.DOC_FEE, 0) AS DOCUMENTS_FEE,
        0 AS PECAH_PU_FEE,
        COALESCE(b.COOL_ROOM, 0) + COALESCE(b.COLD_ROOM, 0) AS COOL_COLD_STORAGE_FEE,
        COALESCE(b.STRN_ROOM, 0) AS STRONG_ROOM_FEE,
        COALESCE(b.AC_ROOM, 0) AS AC_ROOM_FEE,
        COALESCE(b.DG_ROOM, 0) AS DG_ROOM_FEE,
        COALESCE(b.AVI_ROOM, 0) AS AVI_ROOM_FEE,
        COALESCE(b.DG_FEE, 0) AS DANGEROUS_GOOD_CHECK_FEE,
        COALESCE(b.WAIVE_AMT, 0) AS DISCOUNT_FEE,
        0 AS RKSP_FEE,
        COALESCE(b.HWB_NBR, a.COD_HWB_NUM) AS HAWB,
        COALESCE(b.SPLIT_MAWB, 0) AS HAWB_FEE,
        0 AS HAWB_MAWB_FEE,
        COALESCE(b.CARGO_FEE, 0) AS CSC_FEE,
        0 AS ENVIROTAINER_ELEC_FEE,
        COALESCE(b.ACC, 0) AS ADDITIONAL_COSTS,
        COALESCE(b.NAWB_FEE, 0) AS NAWB_FEE,
        COALESCE(b.BARCODE, 0) AS BARCODE_FEE,
        0 AS CARGO_DEVELOPMENT_FEE,
        COALESCE(b.PVG_HANDL, 0) AS DUTIABLE_SHIPMENT_FEE,
        COALESCE(b.FHL_FEE, 0) AS FHL_FEE,
        COALESCE(b.FWB_FEE, 0) AS FWB_FEE,
        COALESCE(b.CIR, 0) AS CARGO_INSPECTION_REPORT_FEE,
        0 AS MATERAI_FEE,
        0 AS PPN_FEE,
        a.FLG_VOID AS FLG_VOID,
        a.FLG_EBS AS FLG_EBS,
        'STANDARD' AS INVOICE_TYPE
      FROM ACC_BIL_INV a 
      LEFT JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR AND b.STATUS = 'Y'
      LEFT JOIN AWB_MST m ON m.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                         AND m.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4))
      LEFT JOIN AWB_SHP s ON s.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                         AND s.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4)) 
                         AND s.COD_AWB_SFX = NVL(a.COD_AWB_SFX, 'P')
      WHERE a.FLG_CRE_NOTE = 'N'
        AND (a.FLG_VOID IS NULL OR a.FLG_VOID <> 'Y')
        AND ${stdWhereDate}
        ${rownumClause}
      ORDER BY a.DAT_INV DESC
    `;
    const resStd = await oracleConn.execute(stdSql, stdBinds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const stdRows = resStd.rows || [];

    // 3. Fetch Credit Note Invoices (Satu bulan ini saat berjalan: TRUNC(SYSDATE, 'MM'))
    const cnSql = `
      SELECT 
        COALESCE(b.INV_NBR, a.COD_INV) AS NO_INVOICE,
        TO_CHAR(COALESCE(a.DAT_INV, b.INV_DATE), 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z' AS TANGGAL,
        COALESCE(b.AWB_NBR, CASE WHEN a.COD_AWB_PFX IS NOT NULL AND a.COD_AWB_NUM IS NOT NULL THEN a.COD_AWB_PFX || a.COD_AWB_NUM ELSE NULL END) AS SMU,
        COALESCE(a.COD_CAR, b.COD_CAR) AS KDAIRLINE,
        COALESCE(
          b.FLT_NBR, 
          (SELECT MAX(r.COD_SHP_CAR || r.COD_SHP_FLT) 
           FROM AWB_SHP_ARR r 
           WHERE r.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
             AND r.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4))),
          s.COD_FLT_CAR_OUT || s.COD_FLT_NUM_OUT
        ) AS FLIGHT_NUMBER,
        COALESCE(b.INL_DOM, a.FLG_DOM_ITL) AS DOM_INT,
        COALESCE(b.IN_OUT, a.FLG_IMP_EXP) AS INC_OUT,
        COALESCE(b.ORI, m.COD_ORI) AS ASAL,
        COALESCE(b.DES, m.COD_FDS) AS TUJUAN,
        COALESCE(b.NOG, REPLACE(s.DES_NOG, ',', '')) AS JENIS_KARGO,
        0 AS TARIF_KARGO,
        COALESCE(b.PCS, 0) AS KOLI,
        COALESCE(b.CWT, a.QTY_CHG_WGT, 0) AS BERAT,
        b.VOL AS VOLUME,
        COALESCE(b.AMT_UNIT, 0) AS JML_HARI,
        COALESCE(b.JASAGUDANG, 0) + COALESCE(b.CGO_HNDL, 0) AS CARGO_CHG,
        0 AS KADE,
        COALESCE(b.NET_AMT_IDR, a.AMT_NET, 0) AS RAW_NET_AMOUNT_IDR,
        COALESCE(b.AMT_TOTAL, a.AMT_TOTAL, 0) AS RAW_AMOUNT_TOTAL,
        0 AS PJT_HANDLING_FEE,
        COALESCE(b.RUSH_FEE, 0) AS RUSH_HANDLING_FEE,
        COALESCE(b.JASAGUDRUS, 0) AS RUSH_SERVICE_FEE,
        0 AS TRANSHIPMENT_FEE,
        0 AS ADMINISTRATION_FEE,
        COALESCE(b.DOC_FEE, 0) AS DOCUMENTS_FEE,
        0 AS PECAH_PU_FEE,
        COALESCE(b.COOL_ROOM, 0) + COALESCE(b.COLD_ROOM, 0) AS COOL_COLD_STORAGE_FEE,
        COALESCE(b.STRN_ROOM, 0) AS STRONG_ROOM_FEE,
        COALESCE(b.AC_ROOM, 0) AS AC_ROOM_FEE,
        COALESCE(b.DG_ROOM, 0) AS DG_ROOM_FEE,
        COALESCE(b.AVI_ROOM, 0) AS AVI_ROOM_FEE,
        COALESCE(b.DG_FEE, 0) AS DANGEROUS_GOOD_CHECK_FEE,
        COALESCE(b.WAIVE_AMT, 0) AS DISCOUNT_FEE,
        0 AS RKSP_FEE,
        COALESCE(b.HWB_NBR, a.COD_HWB_NUM) AS HAWB,
        COALESCE(b.SPLIT_MAWB, 0) AS HAWB_FEE,
        0 AS HAWB_MAWB_FEE,
        COALESCE(b.CARGO_FEE, 0) AS CSC_FEE,
        0 AS ENVIROTAINER_ELEC_FEE,
        COALESCE(b.ACC, 0) AS ADDITIONAL_COSTS,
        COALESCE(b.NAWB_FEE, 0) AS NAWB_FEE,
        COALESCE(b.BARCODE, 0) AS BARCODE_FEE,
        0 AS CARGO_DEVELOPMENT_FEE,
        COALESCE(b.PVG_HANDL, 0) AS DUTIABLE_SHIPMENT_FEE,
        COALESCE(b.FHL_FEE, 0) AS FHL_FEE,
        COALESCE(b.FWB_FEE, 0) AS FWB_FEE,
        COALESCE(b.CIR, 0) AS CARGO_INSPECTION_REPORT_FEE,
        0 AS MATERAI_FEE,
        0 AS PPN_FEE,
        a.FLG_VOID AS FLG_VOID,
        a.FLG_EBS AS FLG_EBS,
        'CREDIT_NOTE' AS INVOICE_TYPE
      FROM ACC_BIL_INV a 
      LEFT JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR AND b.STATUS = 'CN'
      LEFT JOIN AWB_MST m ON m.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                         AND m.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4))
      LEFT JOIN AWB_SHP s ON s.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                         AND s.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4)) 
                         AND s.COD_AWB_SFX = NVL(a.COD_AWB_SFX, 'P')
      WHERE a.FLG_CRE_NOTE = 'Y'
        AND (a.FLG_VOID IS NULL OR a.FLG_VOID <> 'Y')
        AND ${cnWhereDate}
        ${rownumClause}
      ORDER BY a.DAT_INV DESC
    `;
    const resCN = await oracleConn.execute(cnSql, cnBinds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const cnRows = resCN.rows || [];

    console.log(`[Worker] Fetched ${stdRows.length} standard and ${cnRows.length} credit notes from Oracle.`);

    // 4. Map to Prisma models with strict deduplication
    const validStdRows = stdRows.filter((r) => r.NO_INVOICE && r.FLG_VOID !== "Y");
    const validCnRows = cnRows.filter((r) => r.NO_INVOICE && r.FLG_VOID !== "Y");

    const allRows = [];
    const seenStd = new Set();
    const seenCn = new Set();

    for (const r of validStdRows) {
      const invNo = String(r.NO_INVOICE).trim();
      if (!seenStd.has(invNo)) {
        seenStd.add(invNo);
        allRows.push({ ...r, isCN: false });
      }
    }

    // For every CN invoice:
    // Row 1: Standar asli (jika belum ada)
    // Row 2: Credit Note hanya jika FLG_EBS != 'N'
    for (const r of validCnRows) {
      const invNo = String(r.NO_INVOICE).trim();
      if (!seenStd.has(invNo)) {
        seenStd.add(invNo);
        allRows.push({ ...r, isCN: false });
      }
      if (r.FLG_EBS !== "N") {
        const cnNo = invNo.startsWith("CN") ? invNo : `CN${invNo}`;
        if (!seenCn.has(cnNo)) {
          seenCn.add(cnNo);
          allRows.push({ ...r, isCN: true });
        }
      }
    }

    const prismaData = allRows.map((r) => {
      const isCN = r.isCN;
      const rawNet = Number(r.RAW_NET_AMOUNT_IDR || 0);
      const rawTot = Number(r.RAW_AMOUNT_TOTAL || 0);
      const rawWeight = Number(r.BERAT || 0);
      const net = isCN ? -Math.abs(rawNet) : Math.abs(rawNet);
      const tot = isCN ? -Math.abs(rawTot) : Math.abs(rawTot);
      // Requirement: jika data credit note maka WEIGHT/Kg dibuatkan minus (-)
      const weight = isCN ? -Math.abs(rawWeight) : Math.abs(rawWeight);
      const baseNo = String(r.NO_INVOICE).trim();
      const invoiceNo = isCN ? (baseNo.startsWith("CN") ? baseNo : `CN${baseNo}`) : baseNo;

      return {
        no_invoice: invoiceNo,
        tanggal: r.TANGGAL ? new Date(r.TANGGAL) : null,
        smu: r.SMU ? String(r.SMU).trim() : null,
        kdairline: r.KDAIRLINE ? String(r.KDAIRLINE).trim() : null,
        flight_number: r.FLIGHT_NUMBER ? String(r.FLIGHT_NUMBER).trim() : null,
        dom_int: r.DOM_INT ? String(r.DOM_INT).trim() : null,
        inc_out: r.INC_OUT ? String(r.INC_OUT).trim() : null,
        asal: r.ASAL ? String(r.ASAL).trim() : null,
        tujuan: r.TUJUAN ? String(r.TUJUAN).trim() : null,
        jenis_kargo: r.JENIS_KARGO ? String(r.JENIS_KARGO).trim() : null,
        tarif_kargo: 0,
        koli: Number(r.KOLI || 0),
        berat: weight,
        volume: r.VOLUME !== null && r.VOLUME !== undefined ? Number(r.VOLUME) : null,
        jml_hari: Number(r.JML_HARI || 0),
        cargo_chg: Number(r.CARGO_CHG || 0),
        kade: 0,
        total_pendapatan_tanpa_ppn: net,
        total_pendapatan_dengan_ppn: tot,
        pjt_handling_fee: 0,
        rush_handling_fee: Number(r.RUSH_HANDLING_FEE || 0),
        rush_service_fee: Number(r.RUSH_SERVICE_FEE || 0),
        transhipment_fee: 0,
        administration_fee: 0,
        documents_fee: Number(r.DOCUMENTS_FEE || 0),
        pecah_pu_fee: 0,
        cool_cold_storage_fee: Number(r.COOL_COLD_STORAGE_FEE || 0),
        strong_room_fee: Number(r.STRONG_ROOM_FEE || 0),
        ac_room_fee: Number(r.AC_ROOM_FEE || 0),
        dg_room_fee: Number(r.DG_ROOM_FEE || 0),
        avi_room_fee: Number(r.AVI_ROOM_FEE || 0),
        dangerous_good_check_fee: Number(r.DANGEROUS_GOOD_CHECK_FEE || 0),
        discount_fee: Number(r.DISCOUNT_FEE || 0),
        rksp_fee: 0,
        hawb: r.HAWB ? String(r.HAWB).trim() : null,
        hawb_fee: Number(r.HAWB_FEE || 0),
        hawb_mawb_fee: 0,
        csc_fee: Number(r.CSC_FEE || 0),
        envirotainer_elec_fee: 0,
        additional_costs: Number(r.ADDITIONAL_COSTS || 0),
        nawb_fee: Number(r.NAWB_FEE || 0),
        barcode_fee: Number(r.BARCODE_FEE || 0),
        cargo_development_fee: 0,
        dutiable_shipment_fee: Number(r.DUTIABLE_SHIPMENT_FEE || 0),
        fhl_fee: Number(r.FHL_FEE || 0),
        fwb_fee: Number(r.FWB_FEE || 0),
        cargo_inspection_report_fee: Number(r.CARGO_INSPECTION_REPORT_FEE || 0),
        materai_fee: 0,
        ppn_fee: 0,
        status: "N", // Default 'N'
        invoice_type: isCN ? "CREDIT_NOTE" : "STANDARD",
      };
    });

    // 5. Insert using Prisma ORM (createMany with skipDuplicates)
    const uniquePrismaMap = new Map();
    for (const item of prismaData) {
      if (item && item.no_invoice) {
        uniquePrismaMap.set(item.no_invoice.trim(), item);
      }
    }
    const dedupedPrismaData = Array.from(uniquePrismaMap.values());

    const result = await prisma.cargoInvoice.createMany({
      data: dedupedPrismaData,
      skipDuplicates: true, // ON CONFLICT DO NOTHING
    });

    const inserted = result.count;
    const skipped = dedupedPrismaData.length - inserted;
    const durationMs = Date.now() - startTime;

    console.log(`[Worker] Sync complete in ${durationMs}ms:`);
    console.log(`  -> Inserted: ${inserted}`);
    console.log(`  -> Skipped (existing): ${skipped}`);

    // Log to DB via Prisma
    await prisma.cargoSyncLog.create({
      data: {
        trigger_type: "CRON_WORKER",
        total_fetched: allRows.length,
        standard_count: stdRows.length,
        credit_note_count: cnRows.length,
        inserted_count: inserted,
        skipped_count: skipped,
        duration_ms: durationMs,
        status: "SUCCESS",
      },
    }).catch(() => {});

  } catch (err) {
    console.error("[Worker] Sync failed with error:", err.message);
  } finally {
    if (oracleConn) {
      await oracleConn.close().catch(() => {});
    }
  }
}

// Initial sync on startup
runSync("STARTUP");

// Schedule recurring cron
console.log(`[Worker] Scheduling background cron: "${schedule}"`);
cron.schedule(schedule, () => {
  runSync("SCHEDULED_CRON");
});

// Graceful exit
process.on("SIGINT", async () => {
  console.log("\n[Worker] Gracefully shutting down...");
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
});
