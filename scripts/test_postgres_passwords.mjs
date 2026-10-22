import pg from "pg";

const candidates = [
  "cgk3",
  "cosdbcgk",
  "davidaditya",
  "davidadityawinarto",
  "winarto",
  "david",
  "bismillah",
  "indonesia",
  "bandara",
  "cargo",
  "jasagudang",
  "sigo",
  "sigo123",
  "sigokargo",
  "admin123",
  "root123",
  "postgres123",
  "12345",
  "1234",
  "1111",
  "0000",
  "postgre",
  "postgresql",
  "secret",
  "supersecret",
  "jfi",
  "jfi123",
  "jfisystem",
];

async function tryPasswords() {
  for (const pass of candidates) {
    const client = new pg.Client({
      host: "localhost",
      port: 5432,
      user: "postgres",
      password: pass,
      database: "postgres",
      connectionTimeoutMillis: 1000
    });
    try {
      await client.connect();
      console.log("SUCCESS! Password is:", pass);
      await client.end();
      return pass;
    } catch {
      // ignore
    }
  }
  console.log("No match found in candidates.");
}

tryPasswords();
