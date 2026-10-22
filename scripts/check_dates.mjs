import oracledb from "oracledb";

async function checkDates() {
  let conn;
  try {
    try {
      oracledb.initOracleClient({ libDir: "/opt/oracle/instantclient_23_3" });
    } catch (e) {}

    conn = await oracledb.getConnection({
      user: "cgk3",
      password: "cgk3",
      connectString: "192.168.4.71:1521/cosdbcgk"
    });

    const sysdateRes = await conn.execute(
      `SELECT 
        TO_CHAR(SYSDATE, 'YYYY-MM-DD HH24:MI:SS') AS ORACLE_NOW,
        TO_CHAR(TRUNC(SYSDATE), 'YYYY-MM-DD') AS TRUNC_DAY,
        TO_CHAR(TRUNC(SYSDATE, 'MM'), 'YYYY-MM-DD') AS TRUNC_MONTH
       FROM DUAL`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Oracle Server System Date:", sysdateRes.rows[0]);

    // Check latest Standard Invoices in Oracle
    console.log("\nStandard Invoices filtered with a.DAT_INV >= TRUNC(SYSDATE):");
    const stdToday = await conn.execute(
      `SELECT a.COD_INV, TO_CHAR(a.DAT_INV, 'YYYY-MM-DD HH24:MI:SS') AS DAT_INV, TO_CHAR(b.INV_DATE, 'YYYY-MM-DD HH24:MI:SS') AS INV_DATE 
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y'
         AND a.DAT_INV >= TRUNC(SYSDATE) AND a.DAT_INV < TRUNC(SYSDATE) + 1
       AND ROWNUM <= 5`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log(stdToday.rows);

    // Check Credit Note invoices filtered with a.DAT_INV >= TRUNC(SYSDATE, 'MM'):
    console.log("\nCredit Note Invoices filtered with a.DAT_INV >= TRUNC(SYSDATE, 'MM'):");
    const cnMonth = await conn.execute(
      `SELECT a.COD_INV, TO_CHAR(a.DAT_INV, 'YYYY-MM-DD HH24:MI:SS') AS DAT_INV, TO_CHAR(b.INV_DATE, 'YYYY-MM-DD HH24:MI:SS') AS INV_DATE 
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN'
         AND a.DAT_INV >= TRUNC(SYSDATE, 'MM') AND a.DAT_INV < TRUNC(SYSDATE) + 1
       AND ROWNUM <= 5`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log(cnMonth.rows);

    // Check why September was returned earlier!
    console.log("\nSample row WITHOUT date filter (like in test_oracle.mjs earlier):");
    const noFilter = await conn.execute(
      `SELECT a.COD_INV, TO_CHAR(a.DAT_INV, 'YYYY-MM-DD') AS DAT_INV, TO_CHAR(b.INV_DATE, 'YYYY-MM-DD') AS INV_DATE 
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y'
       AND ROWNUM <= 2`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("No filter result:", noFilter.rows);

    // Check b.INV_DATE filter vs a.DAT_INV filter
    const minMaxDates = await conn.execute(
      `SELECT 
        TO_CHAR(MIN(a.DAT_INV), 'YYYY-MM-DD') AS MIN_A_DAT,
        TO_CHAR(MAX(a.DAT_INV), 'YYYY-MM-DD') AS MAX_A_DAT,
        TO_CHAR(MIN(b.INV_DATE), 'YYYY-MM-DD') AS MIN_B_DAT,
        TO_CHAR(MAX(b.INV_DATE), 'YYYY-MM-DD') AS MAX_B_DAT
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.DAT_INV >= TRUNC(SYSDATE, 'MM')`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("\nMin/Max dates in current month query:", minMaxDates.rows[0]);

  } catch (err) {
    console.error("Error:", err);
  } finally {
    if (conn) await conn.close();
  }
}

checkDates();
