import pg from "pg";

const testList = [
  { db: "db_jfi", user: "postgres", pass: "postgres" },
  { db: "db_jfi", user: "postgres", pass: "admin" },
  { db: "db_jfi", user: "postgres", pass: "root" },
  { db: "db_jfi", user: "postgres", pass: "password" },
  { db: "db_jfi", user: "postgres", pass: "123456" },
  { db: "db_jfi", user: "postgres", pass: "12345678" },
  { db: "db_jfi", user: "postgres", pass: "davidadityawinarto" },
  { db: "db_jfi", user: "davidadityawinarto", pass: "" },
  { db: "postgres", user: "postgres", pass: "postgres123" },
  { db: "postgres", user: "postgres", pass: "cgk3" },
  { db: "postgres", user: "postgres", pass: "cosdbcgk" },
  { db: "postgres", user: "postgres", pass: "sigo" },
  { db: "postgres", user: "postgres", pass: "sigo123" },
];

async function run() {
  for (const item of testList) {
    const client = new pg.Client({
      host: "localhost",
      port: 5432,
      database: item.db,
      user: item.user,
      password: item.pass,
      connectionTimeoutMillis: 1000
    });
    try {
      await client.connect();
      console.log("FOUND WORKING PG CONFIG!", item);
      await client.end();
      return;
    } catch (e) {
      // ignore
    }
  }
  console.log("No config matched.");
}
run();
