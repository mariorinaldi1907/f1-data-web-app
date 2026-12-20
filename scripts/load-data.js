// Creates the schema and loads the CSV files in ./data into MySQL.
// Usage: npm run load-data   (reads connection settings from .env)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { parse } = require('csv-parse/sync');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SCHEMA = path.join(__dirname, '..', 'db', 'schema.sql');

// table -> columns to keep (in CSV header names). Load order respects foreign keys.
const TABLES = [
  ['circuits', ['circuitId', 'circuitRef', 'name', 'location', 'country']],
  ['drivers', ['driverId', 'driverRef', 'number', 'code', 'forename', 'surname', 'dob', 'nationality']],
  ['constructors', ['constructorId', 'constructorRef', 'name', 'nationality']],
  ['races', ['raceId', 'year', 'round', 'circuitId', 'name', 'date']],
  ['results', ['resultId', 'raceId', 'driverId', 'constructorId', 'grid', 'position', 'points', 'statusId']],
  ['pit_stops', ['raceId', 'driverId', 'stop', 'lap', 'time', 'duration', 'milliseconds']],
];

const clean = (v) => (v === '\\N' || v === '' ? null : v);

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
  });
  const dbName = process.env.DB_NAME || 'f1_database';
  await db.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await db.query(`USE \`${dbName}\``);
  await db.query(fs.readFileSync(SCHEMA, 'utf8'));

  for (const [table, columns] of TABLES) {
    const rows = parse(fs.readFileSync(path.join(DATA_DIR, `${table}.csv`)), { columns: true });
    const values = rows.map((r) => columns.map((c) => clean(r[c])));
    for (let i = 0; i < values.length; i += 2000) {
      await db.query(`INSERT INTO ${table} (${columns.join(',')}) VALUES ?`, [values.slice(i, i + 2000)]);
    }
    console.log(`Loaded ${values.length} rows into ${table}`);
  }
  await db.end();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
