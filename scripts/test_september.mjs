import "dotenv/config";
import oracledb from "oracledb";

const oracleLibDir = process.env.ORACLE_CLIENT_LIB_DIR || "/opt/oracle/instantclient_23_3";
try {
  oracledb.initOracleClient({ libDir: oracleLibDir });
} catch (e) {}

function buildOracleQuery(isCreditNote, options) {
  const whereClauses = [];
  const binds = {};

  if (isCreditNote) {
    whereClauses.push("a.FLG_CRE_NOTE = 'Y' AND b.STATUS = 'CN'");
    if (options?.startDate) {
      whereClauses.push("a.DAT_INV >= TO_DATE(:startDate, 'YYYY-MM-DD')");
      binds.startDate = options.startDate;
    } else {
      whereClauses.push("a.DAT_INV >= TRUNC(SYSDATE, 'MM')");
    }

    if (options?.endDate) {
      whereClauses.push("a.DAT_INV < TO_DATE(:endDate, 'YYYY-MM-DD') + 1");
      binds.endDate = options.endDate;
    } else {
      whereClauses.push("a.DAT_INV < TRUNC(SYSDATE) + 1");
    }
  } else {
    whereClauses.push("a.FLG_CRE_NOTE = 'N' AND b.STATUS = 'Y'");
    if (options?.startDate) {
      whereClauses.push("a.DAT_INV >= TO_DATE(:startDate, 'YYYY-MM-DD')");
      binds.startDate = options.startDate;
    } else {
      whereClauses.push("a.DAT_INV >= TRUNC(SYSDATE)");
    }

    if (options?.endDate) {
      whereClauses.push("a.DAT_INV < TO_DATE(:endDate, 'YYYY-MM-DD') + 1");
      binds.endDate = options.endDate;
    } else {
      whereClauses.push("a.DAT_INV < TRUNC(SYSDATE) + 1");
    }
  }

  const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const rownumClause = options?.limit ? `AND ROWNUM <= ${Math.floor(options.limit)}` : "";

  const query = `
    SELECT 
      COALESCE(b.INV_NBR, a.COD_INV) AS NO_INVOICE,
      COALESCE(a.DAT_INV, b.INV_DATE) AS TANGGAL,
      TO_CHAR(COALESCE(a.DAT_INV, b.INV_DATE), 'YYYY-MM-DD HH24:MI:SS') AS TANGGAL_STR,
      TO_CHAR(a.DAT_INV, 'YYYY-MM-DD HH24:MI:SS') AS A_DAT_INV,
      TO_CHAR(b.INV_DATE, 'YYYY-MM-DD HH24:MI:SS') AS B_INV_DATE
    FROM ACC_BIL_INV a 
    JOIN INV_NEW_TAB b ON a.COD_INV = b.INV_NBR 
    ${whereString}
    ${rownumClause}
    ORDER BY a.DAT_INV DESC
  `;

  return { query, binds };
}

async function run() {
  const conn = await oracledb.getConnection({
    user: process.env.ORACLE_USER || "cgk3",
    password: process.env.ORACLE_PASSWORD || "cgk3",
    connectString: process.env.ORACLE_CONNECT_STRING || "192.168.4.71:1521/cosdbcgk",
  });

  console.log("--- Testing Standard query with limit 500 ---");
  const std = buildOracleQuery(false, { limit: 500 });
  console.log("SQL:", std.query);
  const resStd = await conn.execute(std.query, std.binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
  console.log(`Standard count returned: ${resStd.rows.length}`);
  const septStd = resStd.rows.filter(r => r.TANGGAL_STR.startsWith("2026-09"));
  console.log(`Standard September rows: ${septStd.length}`);

  console.log("\n--- Testing Credit Note query with limit 500 ---");
  const cn = buildOracleQuery(true, { limit: 500 });
  console.log("SQL:", cn.query);
  const resCN = await conn.execute(cn.query, cn.binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
  console.log(`Credit Note count returned: ${resCN.rows.length}`);
  const septCN = resCN.rows.filter(r => r.TANGGAL_STR.startsWith("2026-09"));
  console.log(`Credit Note September rows: ${septCN.length}`);

  await conn.close();
}

run();
