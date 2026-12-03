import oracledb from "oracledb";
import { CargoInvoice } from "@/types/invoice";

let isOracleClientInitialized = false;
let oracleClientInitError: string | null = null;

export function ensureOracleClient() {
  if (!isOracleClientInitialized) {
    try {
      const libDir =
        process.env.ORACLE_CLIENT_LIB_DIR ||
        (process.platform === "win32" ? "C:\\oracle\\instantclient_19_32" : "/opt/oracle/instantclient_23_3");
      oracledb.initOracleClient({ libDir });
      isOracleClientInitialized = true;
      console.log(`[Oracle] Initialized thick client from ${libDir}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("already been initialized")) {
        isOracleClientInitialized = true;
      } else {
        oracleClientInitError = msg;
        console.error(
          "[Oracle] Thick client init FAILED (falling back to Thin mode, which does not support Oracle DB < 12.1):",
          msg
        );
      }
    }
  }
}

export async function getOracleConnection() {
  ensureOracleClient();
  try {
    return await oracledb.getConnection({
      user: process.env.ORACLE_USER || "cgk3",
      password: process.env.ORACLE_PASSWORD || "cgk3",
      connectString: process.env.ORACLE_CONNECT_STRING || "192.168.4.71:1521/cosdbcgk"
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("NJS-138") && oracleClientInitError) {
      throw new Error(
        `${msg}\nOracle Instant Client (Thick mode) gagal dimuat: ${oracleClientInitError}\n` +
          `Periksa ORACLE_CLIENT_LIB_DIR di .env (saat ini: ${process.env.ORACLE_CLIENT_LIB_DIR || "-"}).`
      );
    }
    throw err;
  }
}

export async function testOracleConnection(): Promise<{ success: boolean; message: string; version?: string }> {
  let conn;
  try {
    conn = await getOracleConnection();
    const res = await conn.execute(`SELECT banner FROM v$version WHERE ROWNUM = 1`);
    const banner = (res.rows?.[0] as string[])?.[0] || "Oracle Database Connected";
    return { success: true, message: "Oracle Connected", version: banner };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return { success: false, message: msg };
  } finally {
    if (conn) {
      await conn.close().catch(() => {});
    }
  }
}

export interface OracleFetchOptions {
  startDate?: string; // YYYY-MM-DD fallback
  endDate?: string;   // YYYY-MM-DD fallback
  limit?: number;     // e.g. 1000
  standardStartDate?: string;
  standardEndDate?: string;
  creditNoteStartDate?: string;
  creditNoteEndDate?: string;
}

function buildOracleQuery(isCreditNote: boolean, options?: OracleFetchOptions) {
  const whereClauses: string[] = [];
  const binds: Record<string, string | number> = {};

  // Requirement: Jika FLG_VOID = Y maka invoice dan credit note tidak dimasukan ke database JAGO
  whereClauses.push("(a.FLG_VOID IS NULL OR a.FLG_VOID <> 'Y')");

  if (isCreditNote) {
    whereClauses.push("a.FLG_CRE_NOTE = 'Y'");

    const sDate = options?.creditNoteStartDate || options?.startDate;
    const eDate = options?.creditNoteEndDate || options?.endDate;

    // Aturan: untuk Credit Note ambil custom tanggal jika diatur, atau default "satu bulan ini saat berjalan" (TRUNC(SYSDATE, 'MM'))
    if (sDate) {
      whereClauses.push("a.DAT_INV >= TO_DATE(:startDate, 'YYYY-MM-DD')");
      binds.startDate = sDate;
    } else {
      whereClauses.push("a.DAT_INV >= TRUNC(SYSDATE, 'MM')");
    }

    if (eDate) {
      whereClauses.push("a.DAT_INV < TO_DATE(:endDate, 'YYYY-MM-DD') + 1");
      binds.endDate = eDate;
    } else {
      whereClauses.push("a.DAT_INV < TRUNC(SYSDATE) + 1");
    }
  } else {
    whereClauses.push("a.FLG_CRE_NOTE = 'N'");

    const sDate = options?.standardStartDate || options?.startDate;
    const eDate = options?.standardEndDate || options?.endDate;

    // Aturan: untuk Invoice Standar ambil custom tanggal jika diatur, atau default "per hari ini" (TRUNC(SYSDATE))
    if (sDate) {
      whereClauses.push("a.DAT_INV >= TO_DATE(:startDate, 'YYYY-MM-DD')");
      binds.startDate = sDate;
    } else {
      whereClauses.push("a.DAT_INV >= TRUNC(SYSDATE)");
    }

    if (eDate) {
      whereClauses.push("a.DAT_INV < TO_DATE(:endDate, 'YYYY-MM-DD') + 1");
      binds.endDate = eDate;
    } else {
      whereClauses.push("a.DAT_INV < TRUNC(SYSDATE) + 1");
    }
  }

  const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const rownumClause = options?.limit ? `AND ROWNUM <= ${Math.floor(options.limit)}` : "";
  const joinStatusClause = isCreditNote ? "AND b.STATUS = 'CN'" : "AND b.STATUS = 'Y'";

  // Complete 49 field mapping query with ACC_BIL_INV as primary table (LEFT JOIN INV_NEW_TAB)
  const query = `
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
      a.FLG_EBS AS FLG_EBS
    FROM ACC_BIL_INV a 
    LEFT JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR ${joinStatusClause}
    LEFT JOIN AWB_MST m ON m.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                       AND m.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4))
    LEFT JOIN AWB_SHP s ON s.COD_AWB_PFX = NVL(a.COD_AWB_PFX, SUBSTR(b.AWB_NBR, 1, 3)) 
                       AND s.COD_AWB_NUM = NVL(a.COD_AWB_NUM, SUBSTR(REPLACE(b.AWB_NBR, '-', ''), 4)) 
                       AND s.COD_AWB_SFX = NVL(a.COD_AWB_SFX, 'P')
    ${whereString}
    ${rownumClause}
    ORDER BY a.DAT_INV DESC
  `;

  return { query, binds };
}

// Convert Oracle Row Object to typed CargoInvoice
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function transformOracleRow(row: any, isCreditNote: boolean): CargoInvoice {
  const rawNet = Number(row.RAW_NET_AMOUNT_IDR ?? 0);
  const rawTotal = Number(row.RAW_AMOUNT_TOTAL ?? 0);
  const rawWeight = Number(row.BERAT ?? 0);
  const baseInvoiceNo = String(row.NO_INVOICE || "").trim();

  // Requirement: jika cn maka tambahkan minus(-) dan tambahkan CN didepan nomor invoice
  const invoiceNo = isCreditNote
    ? (baseInvoiceNo.startsWith("CN") ? baseInvoiceNo : `CN${baseInvoiceNo}`)
    : baseInvoiceNo;

  const netAmount = isCreditNote ? -Math.abs(rawNet) : Math.abs(rawNet);
  const totalAmount = isCreditNote ? -Math.abs(rawTotal) : Math.abs(rawTotal);
  // Requirement: jika data credit note maka WEIGHT/Kg dibuatkan minus (-)
  const weight = isCreditNote ? -Math.abs(rawWeight) : Math.abs(rawWeight);

  return {
    no_invoice: invoiceNo,
    tanggal: row.TANGGAL ? new Date(row.TANGGAL) : null,
    smu: row.SMU ? String(row.SMU).trim() : null,
    kdairline: row.KDAIRLINE ? String(row.KDAIRLINE).trim() : null,
    flight_number: row.FLIGHT_NUMBER ? String(row.FLIGHT_NUMBER).trim() : null,
    dom_int: row.DOM_INT ? String(row.DOM_INT).trim() : null,
    inc_out: row.INC_OUT ? String(row.INC_OUT).trim() : null,
    asal: row.ASAL ? String(row.ASAL).trim() : null,
    tujuan: row.TUJUAN ? String(row.TUJUAN).trim() : null,
    jenis_kargo: row.JENIS_KARGO ? String(row.JENIS_KARGO).trim() : null,
    tarif_kargo: 0,
    koli: Number(row.KOLI ?? 0),
    berat: weight,
    volume: row.VOLUME !== null && row.VOLUME !== undefined ? Number(row.VOLUME) : null,
    jml_hari: Number(row.JML_HARI ?? 0),
    cargo_chg: Number(row.CARGO_CHG ?? 0),
    kade: 0,
    total_pendapatan_tanpa_ppn: netAmount,
    total_pendapatan_dengan_ppn: totalAmount,
    pjt_handling_fee: 0,
    rush_handling_fee: Number(row.RUSH_HANDLING_FEE ?? 0),
    rush_service_fee: Number(row.RUSH_SERVICE_FEE ?? 0),
    transhipment_fee: 0,
    administration_fee: 0,
    documents_fee: Number(row.DOCUMENTS_FEE ?? 0),
    pecah_pu_fee: 0,
    cool_cold_storage_fee: Number(row.COOL_COLD_STORAGE_FEE ?? 0),
    strong_room_fee: Number(row.STRONG_ROOM_FEE ?? 0),
    ac_room_fee: Number(row.AC_ROOM_FEE ?? 0),
    dg_room_fee: Number(row.DG_ROOM_FEE ?? 0),
    avi_room_fee: Number(row.AVI_ROOM_FEE ?? 0),
    dangerous_good_check_fee: Number(row.DANGEROUS_GOOD_CHECK_FEE ?? 0),
    discount_fee: Number(row.DISCOUNT_FEE ?? 0),
    rksp_fee: 0,
    hawb: row.HAWB ? String(row.HAWB).trim() : null,
    hawb_fee: Number(row.HAWB_FEE ?? 0),
    hawb_mawb_fee: 0,
    csc_fee: Number(row.CSC_FEE ?? 0),
    envirotainer_elec_fee: 0,
    additional_costs: Number(row.ADDITIONAL_COSTS ?? 0),
    nawb_fee: Number(row.NAWB_FEE ?? 0),
    barcode_fee: Number(row.BARCODE_FEE ?? 0),
    cargo_development_fee: 0,
    dutiable_shipment_fee: Number(row.DUTIABLE_SHIPMENT_FEE ?? 0),
    fhl_fee: Number(row.FHL_FEE ?? 0),
    fwb_fee: Number(row.FWB_FEE ?? 0),
    cargo_inspection_report_fee: Number(row.CARGO_INSPECTION_REPORT_FEE ?? 0),
    materai_fee: 0,
    ppn_fee: 0,
    status: "N", // Default 'N'
    invoice_type: isCreditNote ? "CREDIT_NOTE" : "STANDARD"
  };
}

/**
 * Fetch Standard Invoices (FLG_CRE_NOTE = 'N' AND FLG_VOID <> 'Y')
 */
export async function fetchStandardInvoices(options?: OracleFetchOptions): Promise<CargoInvoice[]> {
  const conn = await getOracleConnection();
  try {
    const { query, binds } = buildOracleQuery(false, options);
    const res = await conn.execute(query, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const rows = (res.rows || []) as any[];
    const result: CargoInvoice[] = [];
    const seen = new Set<string>();

    for (const r of rows) {
      if (!r.NO_INVOICE || r.FLG_VOID === "Y") continue;
      const baseNo = String(r.NO_INVOICE).trim();
      if (seen.has(baseNo)) continue;
      seen.add(baseNo);
      result.push(transformOracleRow(r, false));
    }

    return result;
  } finally {
    await conn.close().catch(() => {});
  }
}

/**
 * Fetch Credit Note Invoices (FLG_CRE_NOTE = 'Y' AND FLG_VOID <> 'Y')
 * Sesuai instruksi:
 * 1) Jika FLG_VOID = 'Y', invoice & CN tidak dimasukan ke database JAGO
 * 2) Row 1: Invoice Standar asli (selalu dibuat)
 * 3) Row 2: Invoice Credit Note hanya dibuat jika FLG_EBS != 'N' (Jika FLG_EBS = N maka dibuat hanya invoice standard saja tidak dengan credit note)
 */
export async function fetchCreditNoteInvoices(options?: OracleFetchOptions): Promise<CargoInvoice[]> {
  const conn = await getOracleConnection();
  try {
    const { query, binds } = buildOracleQuery(true, options);
    const res = await conn.execute(query, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const rows = (res.rows || []) as any[];
    const result: CargoInvoice[] = [];
    const seen = new Set<string>();

    for (const r of rows) {
      if (!r.NO_INVOICE) continue;
      // Requirement: Jika FLG_VOID = Y maka invoice dan credit note tidak dimasukan ke database JAGO
      if (r.FLG_VOID === "Y") continue;

      const baseNo = String(r.NO_INVOICE).trim();
      if (seen.has(baseNo)) continue;
      seen.add(baseNo);

      // Row 1: Invoice Standar asli (selalu dibuat)
      result.push(transformOracleRow(r, false));

      // Requirement: Jika FLG_EBS = N maka dibuat hanya invoice standard saja tidak dengan credit note
      // Row 2: Credit Note hanya dibuat jika FLG_EBS != 'N'
      if (r.FLG_EBS !== "N") {
        result.push(transformOracleRow(r, true));
      }
    }

    return result;
  } finally {
    await conn.close().catch(() => {});
  }
}

/**
 * Fetch both Standard & Credit Note invoices combined with strict deduplication
 */
export async function fetchAllOracleInvoices(options?: OracleFetchOptions): Promise<{
  standard: CargoInvoice[];
  creditNotes: CargoInvoice[];
  all: CargoInvoice[];
}> {
  const [standardOnly, cnCombined] = await Promise.all([
    fetchStandardInvoices(options),
    fetchCreditNoteInvoices(options)
  ]);

  const creditNotes = cnCombined.filter((inv) => inv.invoice_type === "CREDIT_NOTE");
  const cnAsStandard = cnCombined.filter((inv) => inv.invoice_type === "STANDARD");

  // Deduplicate by no_invoice
  const allMap = new Map<string, CargoInvoice>();
  for (const inv of [...standardOnly, ...cnCombined]) {
    allMap.set(inv.no_invoice, inv);
  }
  const all = Array.from(allMap.values());

  const standardMap = new Map<string, CargoInvoice>();
  for (const inv of [...standardOnly, ...cnAsStandard]) {
    standardMap.set(inv.no_invoice, inv);
  }
  const standard = Array.from(standardMap.values());

  return {
    standard,
    creditNotes,
    all
  };
}
