import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";

// Runs the SQL files in ../supabase/migrations that have not run yet: npm run db:migrate
// Needs SUPABASE_DB_URL in .env.local: Supabase dashboard > Connect > Session pooler, with your database password filled in.
// Remembers what ran in the same table as the Supabase CLI, so both can be used.

const url = process.env.SUPABASE_DB_URL;
if (!url || url.includes("[YOUR-PASSWORD]")) {
  console.error("Put SUPABASE_DB_URL in backend/.env.local first, with your database password in place of [YOUR-PASSWORD].");
  process.exit(1);
}

const folder = new URL("../../supabase/migrations/", import.meta.url);
const files = readdirSync(folder).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
const sql = postgres(url, { ssl: "require", max: 1, onnotice: () => {} });
try {
  await sql`create schema if not exists supabase_migrations`;
  await sql`create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`;
  const done = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((r) => r.version));
  // A database made before this script, by pasting the file into the SQL Editor, already has the tables.
  const [{ pasted }] = await sql`select to_regclass('public.requests') is not null as pasted`;
  for (const file of files) {
    const [version, name] = [file.split("_")[0], file.slice(file.indexOf("_") + 1, -4)];
    if (done.has(version)) continue;
    if (pasted && done.size === 0 && file === files[0]) console.log(`Skipped ${file}: its tables are already there`);
    else {
      await sql.unsafe(readFileSync(new URL(file, folder), "utf8"));
      console.log(`Ran ${file}`);
    }
    await sql`insert into supabase_migrations.schema_migrations (version, name, statements) values (${version}, ${name}, ${[]})`;
  }
  console.log("The database is up to date.");
} catch (e) {
  // The message from Postgres, never the address: it holds the password.
  console.error(`Stopped: ${e instanceof Error ? e.message : "unknown error"}. Nothing in the failed file was changed.`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
