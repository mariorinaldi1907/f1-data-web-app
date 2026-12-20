require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');

const app = express();
const port = process.env.PORT || 3000;

const db = mysql
  .createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'f1_database',
    connectionLimit: 5,
  })
  .promise();

app.use(express.static('public'));

// Each analysis: a route, a title, a short explanation and the SQL behind it.
const ANALYSES = [
  {
    path: '/fastest-pitstop',
    title: 'Fastest pit stops by driver',
    description: 'Drivers with the lowest average pit stop time (pit lane entry to exit), counting drivers with at least 20 recorded stops and ignoring stops over 60 s (red flags, repairs).',
    sql: `
      SELECT CONCAT(d.forename, ' ', d.surname) AS driver,
             COUNT(*) AS stops,
             ROUND(AVG(p.milliseconds) / 1000, 3) AS avg_seconds
      FROM pit_stops p
      JOIN drivers d ON p.driverId = d.driverId
      WHERE p.milliseconds < 60000
      GROUP BY d.driverId, d.forename, d.surname
      HAVING COUNT(*) >= 20
      ORDER BY avg_seconds ASC
      LIMIT 10`,
  },
  {
    path: '/podium-stops',
    title: 'Podium vs non-podium stop count',
    description: 'Average number of pit stops per race for podium finishers compared with everyone else (including non-finishers).',
    sql: `
      SELECT CASE WHEN sub.position <= 3 THEN 'Podium' ELSE 'Non-podium' END AS category,
             COUNT(*) AS race_entries,
             ROUND(AVG(sub.stop_count), 2) AS avg_stops
      FROM (
        SELECT r.raceId, r.driverId, r.position, COUNT(*) AS stop_count
        FROM results r
        JOIN pit_stops p ON r.raceId = p.raceId AND r.driverId = p.driverId
        GROUP BY r.raceId, r.driverId, r.position
      ) AS sub
      GROUP BY category`,
  },
  {
    path: '/stop-vs-position',
    title: 'Stop count vs final position',
    description: 'For classified finishers, the average finishing position grouped by how many pit stops the driver made.',
    sql: `
      SELECT sub.num_stops,
             COUNT(*) AS race_entries,
             ROUND(AVG(sub.position), 2) AS avg_finish_position
      FROM (
        SELECT r.raceId, r.driverId, r.position, COUNT(*) AS num_stops
        FROM results r
        JOIN pit_stops p ON r.raceId = p.raceId AND r.driverId = p.driverId
        WHERE r.position IS NOT NULL
        GROUP BY r.raceId, r.driverId, r.position
      ) AS sub
      GROUP BY sub.num_stops
      ORDER BY sub.num_stops`,
  },
  {
    path: '/early-stops-podium',
    title: 'First pit lap of podium finishers',
    description: 'On which lap the first, second and third placed drivers made their first stop, on average.',
    sql: `
      SELECT sub.position,
             COUNT(*) AS race_entries,
             ROUND(AVG(sub.first_pit_lap), 1) AS avg_first_pit_lap,
             MIN(sub.first_pit_lap) AS earliest,
             MAX(sub.first_pit_lap) AS latest
      FROM (
        SELECT r.raceId, r.driverId, r.position, MIN(p.lap) AS first_pit_lap
        FROM results r
        JOIN pit_stops p ON r.raceId = p.raceId AND r.driverId = p.driverId
        WHERE r.position <= 3
        GROUP BY r.raceId, r.driverId, r.position
      ) AS sub
      GROUP BY sub.position
      ORDER BY sub.position`,
  },
  {
    path: '/position-change-vs-lap',
    title: 'First pit lap vs positions gained',
    description: 'Places gained from grid to finish (positive = gained), grouped by the lap of the first stop in 5-lap buckets.',
    sql: `
      SELECT CONCAT(sub.bucket * 5, '-', sub.bucket * 5 + 4) AS first_pit_laps,
             COUNT(*) AS race_entries,
             ROUND(AVG(sub.grid - sub.position), 2) AS avg_positions_gained
      FROM (
        SELECT r.raceId, r.driverId, r.grid, r.position, FLOOR(MIN(p.lap) / 5) AS bucket
        FROM results r
        JOIN pit_stops p ON r.raceId = p.raceId AND r.driverId = p.driverId
        WHERE r.position IS NOT NULL AND r.grid > 0
        GROUP BY r.raceId, r.driverId, r.grid, r.position
      ) AS sub
      GROUP BY sub.bucket
      ORDER BY sub.bucket`,
  },
  {
    path: '/longest-pit-circuits',
    title: 'Circuits with the longest pit stops',
    description: 'Circuits with the highest average pit time. Stops longer than 60 s (red flags, repairs) are excluded so they do not skew the result.',
    sql: `
      SELECT c.name AS circuit, c.country,
             COUNT(*) AS stops,
             ROUND(AVG(p.milliseconds) / 1000, 3) AS avg_seconds
      FROM pit_stops p
      JOIN races r ON p.raceId = r.raceId
      JOIN circuits c ON r.circuitId = c.circuitId
      WHERE p.milliseconds < 60000
      GROUP BY c.circuitId, c.name, c.country
      ORDER BY avg_seconds DESC
      LIMIT 10`,
  },
];

const escapeHtml = (value) =>
  String(value ?? '—').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

function page(title, body) {
  const nav = ANALYSES.map((a) => `<a href="${a.path}">${escapeHtml(a.title)}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} | F1 Pit Stop Analysis</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <header><a class="brand" href="/">F1 Pit Stop Analysis</a><nav>${nav}</nav></header>
  <main>${body}</main>
</body>
</html>`;
}

function table(rows) {
  if (!rows.length) return '<p>No rows returned.</p>';
  const cols = Object.keys(rows[0]);
  const head = cols.map((c) => `<th>${escapeHtml(c.replace(/_/g, ' '))}</th>`).join('');
  const body = rows.map((r) => `<tr>${cols.map((c) => `<td>${escapeHtml(r[c])}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

app.get('/', (req, res) => {
  const cards = ANALYSES.map(
    (a) => `<a class="card" href="${a.path}"><h2>${escapeHtml(a.title)}</h2><p>${escapeHtml(a.description)}</p></a>`
  ).join('');
  res.send(page('Home', `<h1>How do pit stops shape a Formula 1 race?</h1>
    <p class="lead">Six SQL analyses over the Ergast F1 dataset (races, results and pit stops). Every page shows the result and the query behind it.</p>
    <div class="cards">${cards}</div>`));
});

for (const analysis of ANALYSES) {
  app.get(analysis.path, async (req, res) => {
    try {
      const [rows] = await db.query(analysis.sql);
      if (req.query.format === 'json') return res.json(rows);
      res.send(page(analysis.title, `<h1>${escapeHtml(analysis.title)}</h1>
        <p class="lead">${escapeHtml(analysis.description)}</p>
        ${table(rows)}
        <p><a href="${analysis.path}?format=json">View as JSON</a></p>
        <details><summary>SQL query</summary><pre>${escapeHtml(analysis.sql.trim())}</pre></details>`));
    } catch (err) {
      console.error(`Query failed for ${analysis.path}:`, err.message);
      res.status(500).send(page('Error', '<h1>Something went wrong</h1><p>The database query failed. Check the server log and that the data is loaded (<code>npm run load-data</code>).</p>'));
    }
  });
}

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
