import oracledb from "oracledb";

async function testDateFilters() {
  let connection;
  try {
    try {
      oracledb.initOracleClient({ libDir: "/opt/oracle/instantclient_23_3" });
    } catch (e) {
      // ignore
    }

    connection = await oracledb.getConnection({
      user: "cgk3",
      password: "cgk3",
      connectString: "192.168.4.71:1521/cosdbcgk"
    });

    const sysdateRes = await connection.execute(
      `SELECT 
        TO_CHAR(SYSDATE, 'YYYY-MM-DD HH24:MI:SS') AS NOW,
        TO_CHAR(TRUNC(SYSDATE), 'YYYY-MM-DD HH24:MI:SS') AS TODAY_START,
        TO_CHAR(TRUNC(SYSDATE, 'MM'), 'YYYY-MM-DD HH24:MI:SS') AS MONTH_START 
       FROM DUAL`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Oracle Date Info:", sysdateRes.rows[0]);

    // Standard invoices today
    const stdCountRes = await connection.execute(
      `SELECT COUNT(*) AS CNT 
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV=b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS='Y' 
         AND a.DAT_INV >= TRUNC(SYSDATE) AND a.DAT_INV < TRUNC(SYSDATE) + 1`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Standard invoices TODAY (per hari ini):", stdCountRes.rows[0].CNT);

    // Credit Note invoices current month
    const cnCountRes = await connection.execute(
      `SELECT COUNT(*) AS CNT 
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV=b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'Y' AND b.STATUS='CN' 
         AND a.DAT_INV >= TRUNC(SYSDATE, 'MM') AND a.DAT_INV < TRUNC(SYSDATE) + 1`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Credit Note invoices THIS MONTH (satu bulan ini saat berjalan):", cnCountRes.rows[0].CNT);

  } catch (err) {
    console.error("Error:", err);
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

testDateFilters();
