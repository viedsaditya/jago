import oracledb from "oracledb";

async function testOracle() {
  let connection;
  try {
    console.log("Initializing Oracle client (thick mode)...");
    try {
      oracledb.initOracleClient({ libDir: "/opt/oracle/instantclient_23_3" });
      console.log("initOracleClient succeeded with /opt/oracle/instantclient_23_3");
    } catch (e) {
      console.log("initOracleClient note:", e.message);
    }

    console.log("Connecting to Oracle at 192.168.4.71:1521/cosdbcgk...");
    connection = await oracledb.getConnection({
      user: "cgk3",
      password: "cgk3",
      connectString: "192.168.4.71:1521/cosdbcgk"
    });
    console.log("Successfully connected to Oracle DB in Thick Mode!");

    // Check ACC_BIL_INV columns
    console.log("\nInspecting columns of ACC_BIL_INV:");
    const resA = await connection.execute(
      `SELECT column_name, data_type FROM all_tab_columns WHERE table_name = 'ACC_BIL_INV' ORDER BY column_id`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log(resA.rows.map(r => `${r.COLUMN_NAME} (${r.DATA_TYPE})`).join(", "));

    // Check INV_NEW_TAB columns
    console.log("\nInspecting columns of INV_NEW_TAB:");
    const resB = await connection.execute(
      `SELECT column_name, data_type FROM all_tab_columns WHERE table_name = 'INV_NEW_TAB' ORDER BY column_id`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log(resB.rows.map(r => `${r.COLUMN_NAME} (${r.DATA_TYPE})`).join(", "));

    // Sample query for standard invoice
    console.log("\nSample Standard Invoice query test (ROWNUM <= 2):");
    const sampleStd = await connection.execute(
      `SELECT a.*, b.*
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y' AND ROWNUM <= 2`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Found standard rows:", sampleStd.rows.length);
    if (sampleStd.rows.length > 0) {
      console.log("Row keys:", Object.keys(sampleStd.rows[0]));
      console.log("Sample standard row 0:", sampleStd.rows[0]);
    }

    // Sample query for credit note
    console.log("\nSample Credit Note query test (ROWNUM <= 2):");
    const sampleCN = await connection.execute(
      `SELECT a.*, b.*
       FROM ACC_BIL_INV a JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
       WHERE a.FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN' AND ROWNUM <= 2`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );
    console.log("Found CN rows:", sampleCN.rows.length);
    if (sampleCN.rows.length > 0) {
      console.log("Sample CN row 0:", sampleCN.rows[0]);
    }

  } catch (err) {
    console.error("Oracle Error:", err);
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

testOracle();
