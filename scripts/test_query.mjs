import oracledb from "oracledb";

async function testQueries() {
  let connection;
  try {
    try {
      oracledb.initOracleClient({ libDir: "/opt/oracle/instantclient_23_3" });
    } catch (e) {
      // already initialized
    }
    connection = await oracledb.getConnection({
      user: "cgk3",
      password: "cgk3",
      connectString: "192.168.4.71:1521/cosdbcgk"
    });

    console.log("Testing Standard Query...");
    const stdSql = `
      SELECT 
        COALESCE(b.INV_NBR, a.COD_INV) AS NO_INVOICE,
        COALESCE(a.DAT_INV, b.INV_DATE) AS TANGGAL,
        COALESCE(b.AWB_NBR, CASE WHEN a.COD_AWB_PFX IS NOT NULL AND a.COD_AWB_NUM IS NOT NULL THEN a.COD_AWB_PFX || a.COD_AWB_NUM ELSE NULL END) AS SMU,
        COALESCE(a.COD_CAR, b.COD_CAR) AS KDAIRLINE,
        b.FLT_NBR AS FLIGHT_NUMBER,
        COALESCE(b.INL_DOM, a.FLG_DOM_ITL) AS DOM_INT,
        COALESCE(b.IN_OUT, a.FLG_IMP_EXP) AS INC_OUT,
        b.ORI AS ASAL,
        b.DES AS TUJUAN,
        b.NOG AS JENIS_KARGO,
        0 AS TARIF_KARGO,
        b.PCS AS KOLI,
        b.CWT AS BERAT,
        b.VOL AS VOLUME,
        b.AMT_UNIT AS JML_HARI,
        COALESCE(b.JASAGUDANG, 0) + COALESCE(b.CGO_HNDL, 0) AS CARGO_CHG,
        0 AS KADE,
        COALESCE(b.NET_AMT_IDR, a.AMT_NET, 0) AS TOTAL_PENDAPATAN_TANPA_PPN,
        COALESCE(b.AMT_TOTAL, a.AMT_TOTAL, 0) AS TOTAL_PENDAPATAN_DENGAN_PPN,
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
        'STANDARD' AS INVOICE_TYPE
      FROM ACC_BIL_INV a 
      JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
      WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y' AND ROWNUM <= 2
    `;
    const resStd = await connection.execute(stdSql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
    console.log("Standard result:", resStd.rows[0]);

    console.log("\nTesting Credit Note Query (Menghasilkan 2 rows data per CN: Standar + CN)...");
    const cnRawSql = `
      SELECT 
        COALESCE(b.INV_NBR, a.COD_INV) AS NO_INVOICE,
        COALESCE(a.DAT_INV, b.INV_DATE) AS TANGGAL,
        COALESCE(b.AWB_NBR, CASE WHEN a.COD_AWB_PFX IS NOT NULL AND a.COD_AWB_NUM IS NOT NULL THEN a.COD_AWB_PFX || a.COD_AWB_NUM ELSE NULL END) AS SMU,
        COALESCE(a.COD_CAR, b.COD_CAR) AS KDAIRLINE,
        b.FLT_NBR AS FLIGHT_NUMBER,
        COALESCE(b.INL_DOM, a.FLG_DOM_ITL) AS DOM_INT,
        COALESCE(b.IN_OUT, a.FLG_IMP_EXP) AS INC_OUT,
        b.ORI AS ASAL,
        b.DES AS TUJUAN,
        b.NOG AS JENIS_KARGO,
        0 AS TARIF_KARGO,
        b.PCS AS KOLI,
        b.CWT AS BERAT,
        b.VOL AS VOLUME,
        b.AMT_UNIT AS JML_HARI,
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
        0 AS PPN_FEE
      FROM ACC_BIL_INV a 
      JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
      WHERE a.FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN' AND ROWNUM <= 1
    `;
    const resCN = await connection.execute(cnRawSql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const raw = resCN.rows[0];

    if (raw) {
      const baseNo = raw.NO_INVOICE;
      const rawNet = Number(raw.RAW_NET_AMOUNT_IDR || 0);
      const rawTot = Number(raw.RAW_AMOUNT_TOTAL || 0);

      // Row 1: Invoice Standar Asli
      const row1_Standard = {
        ...raw,
        NO_INVOICE: baseNo,
        TOTAL_PENDAPATAN_TANPA_PPN: Math.abs(rawNet),
        TOTAL_PENDAPATAN_DENGAN_PPN: Math.abs(rawTot),
        INVOICE_TYPE: "STANDARD"
      };
      delete row1_Standard.RAW_NET_AMOUNT_IDR;
      delete row1_Standard.RAW_AMOUNT_TOTAL;

      // Row 2: Invoice Credit Note dengan prefix 'CN' dan nilai minus (-)
      const row2_CreditNote = {
        ...raw,
        NO_INVOICE: `CN${baseNo}`,
        TOTAL_PENDAPATAN_TANPA_PPN: -Math.abs(rawNet),
        TOTAL_PENDAPATAN_DENGAN_PPN: -Math.abs(rawTot),
        INVOICE_TYPE: "CREDIT_NOTE"
      };
      delete row2_CreditNote.RAW_NET_AMOUNT_IDR;
      delete row2_CreditNote.RAW_AMOUNT_TOTAL;

      console.log("\n[ROW 1 DARI 2 - INVOICE STANDAR ASLI (POSITIF)]:");
      console.log(row1_Standard);

      console.log("\n[ROW 2 DARI 2 - INVOICE CREDIT NOTE (PREFIX 'CN' & NILAI MINUS)]:");
      console.log(row2_CreditNote);
    }

  } catch (err) {
    console.error("Query Error:", err);
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

testQueries();
