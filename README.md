# F1 Pit Stop Analysis

A small Express + MySQL web app that asks one question of Formula 1 data from 1950 to 2024 (pit stop timings start in 2011): **how much do pit stops shape a race result?** Six SQL analyses, each shown as a table along with the query behind it.

![Home page](docs/home.png)

## Analyses

| Page | Question |
|------|----------|
| Fastest pit stops by driver | Which drivers have the lowest average pit-lane time (minimum 20 stops)? |
| Podium vs non-podium stop count | Do podium finishers stop less often? |
| Stop count vs final position | How does the number of stops relate to finishing position? |
| First pit lap of podium finishers | When do P1, P2 and P3 make their first stop? |
| First pit lap vs positions gained | Does stopping early or late gain places from the grid? |
| Circuits with the longest pit stops | Which circuits have the slowest pit lanes? |

Some findings from the data (2011–2024 pit stop records):

- Podium finishers average **1.96** stops per race, against **2.05** for everyone else
- One-stop drivers finish **8.66** on average. With three stops that drops to **10.36**.
- Imola, Paul Ricard and Sochi have the longest average pit-lane times

![Stop count vs final position](docs/analysis.png)

Every page also has a JSON version: add `?format=json` to the URL.

## Run it

Requirements: Node.js 18+ and MySQL 8+.

```bash
npm install
cp .env.example .env      # then fill in your MySQL user and password
npm run load-data         # creates the database and loads the CSVs in data/
npm start                 # http://localhost:3000
```

`npm run load-data` creates the database named in `DB_NAME` if it doesn't exist, rebuilds the tables from `db/schema.sql`, and bulk-inserts about 40,000 rows. It needs no `LOAD DATA INFILE` permissions.

### Environment variables

| Variable | Example | Notes |
|----------|---------|-------|
| `DB_HOST` | `localhost` | |
| `DB_PORT` | `3306` | optional |
| `DB_USER` | `root` | |
| `DB_PASSWORD` | `your_mysql_password` | never commit your real `.env` |
| `DB_NAME` | `f1_database` | |
| `PORT` | `3000` | optional |

## Data model

```
circuits ─< races ─< results >─ drivers
                 └─< pit_stops >─┘
constructors ─< results
```

- `results`: one row per driver per race (grid, finishing position, points)
- `pit_stops`: one row per stop (lap, duration in milliseconds)

The analyses join `results` to `pit_stops` on `(raceId, driverId)` and aggregate per driver-race before summarising, so a driver with three stops counts once in a race, not three times. Stops longer than 60 seconds (red flags, repairs) are left out of the timing analyses.

## Data source

The CSVs in `data/` come from the [Ergast Motor Racing Database](https://ergast.com/mrd/) (CC BY-NC-SA 3.0), as republished on Kaggle.

## What I learned

- Designing a normalised schema from flat CSV files, with primary and foreign keys and an index on the join columns
- Writing SQL that is valid under `ONLY_FULL_GROUP_BY`, and aggregating in two steps to avoid double counting
- Keeping credentials out of the code with environment variables

## Background

Built for the Databases and Advanced Data Techniques module of my BSc Computer Science (University of London). After submission it was reworked to fix the data import (the original `LOAD DATA` script mapped the results columns wrongly), make every query valid on a default MySQL 8 install, and show results as readable tables.
