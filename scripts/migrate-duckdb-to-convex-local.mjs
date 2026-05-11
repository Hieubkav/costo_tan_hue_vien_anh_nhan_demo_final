import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { Database } from "duckdb-async";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const envPath = path.join(root, ".env.local");
const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const url = env.match(/^NEXT_PUBLIC_CONVEX_URL=(.+)$/m)?.[1]?.trim() ?? process.env.NEXT_PUBLIC_CONVEX_URL;

if (!url) {
  throw new Error("Thiếu NEXT_PUBLIC_CONVEX_URL. Chạy `bunx convex dev --configure` trước.");
}

const dbPath = path.join(root, "data", "costco.duckdb");
const client = new ConvexHttpClient(url);
const args = new Set(process.argv.slice(2));
const attendanceOffsetArg = process.argv.find((arg) => arg.startsWith("--attendance-offset="));
const attendanceOffset = attendanceOffsetArg ? Number(attendanceOffsetArg.split("=")[1]) : 0;

function chunk(rows, size) {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function all(conn, sql) {
  return await conn.all(sql);
}

const db = await Database.create(dbPath);
const conn = await db.connect();

try {
  const months = await all(conn, `SELECT * FROM months ORDER BY month`);
  const departments = await all(conn, `SELECT * FROM departments ORDER BY month_id, code`);
  const shifts = await all(conn, `SELECT * FROM shifts ORDER BY month_id, name`);
  const leaveTypes = await all(conn, `SELECT * FROM leave_types ORDER BY month_id, code`);
  const specialGroups = await all(conn, `SELECT * FROM special_groups ORDER BY month_id, code`);
  const allocRules = await all(conn, `SELECT * FROM alloc_rules ORDER BY month_id, id`);
  const distributionStatus = await all(conn, `SELECT * FROM distribution_status ORDER BY month_id`);
  const employees = await all(conn, `
    SELECT e.*, m.month AS month_value
    FROM employees e
    JOIN months m ON m.id = e.month_id
    ORDER BY e.month_id, e.code
  `);
  const distributionResults = await all(conn, `
    SELECT dr.*, m.month AS month_value
    FROM distribution_results dr
    JOIN months m ON m.id = dr.month_id
    ORDER BY dr.month_id, dr.employee_id, dr.day
  `);

  console.log("DuckDB source:", {
    months: months.length,
    departments: departments.length,
    shifts: shifts.length,
    leaveTypes: leaveTypes.length,
    specialGroups: specialGroups.length,
    allocRules: allocRules.length,
    employees: employees.length,
    distributionResults: distributionResults.length,
  });

  if (!args.has("--skip-config")) {
    await client.mutation(api.duckdbMigration.importConfig, {
      months,
      departments,
      shifts,
      leaveTypes,
      specialGroups,
      allocRules,
      distributionStatus,
    });
    console.log("Imported config");
  }

  let employeeImported = 0;
  if (!args.has("--skip-employees")) {
    for (const part of chunk(employees, 100)) {
      const result = await client.mutation(api.duckdbMigration.importEmployees, { rows: part });
      employeeImported += result.imported;
      console.log(`Imported employees: ${employeeImported}/${employees.length}`);
    }
  }

  let attendanceImported = attendanceOffset;
  for (const part of chunk(distributionResults.slice(attendanceOffset), 500)) {
    const result = await client.mutation(api.duckdbMigration.importAttendance, { rows: part });
    attendanceImported += result.imported;
    console.log(`Imported attendance: ${attendanceImported}/${distributionResults.length}`);
  }

  const summary = await client.query(api.duckdbMigration.getMigrationSummary, {});
  console.log("Convex target:", JSON.stringify(summary, null, 2));
} finally {
  await conn.close();
}
