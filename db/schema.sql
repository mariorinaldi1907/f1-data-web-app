-- F1 pit stop analysis schema (MySQL 8+)
-- Data: Ergast Motor Racing dataset (CSV export), stored in ../data

DROP TABLE IF EXISTS pit_stops, results, races, constructors, drivers, circuits;

CREATE TABLE drivers (
  driverId    INT PRIMARY KEY,
  driverRef   VARCHAR(50),
  number      INT NULL,
  code        VARCHAR(10) NULL,
  forename    VARCHAR(50),
  surname     VARCHAR(50),
  dob         DATE NULL,
  nationality VARCHAR(50)
);

CREATE TABLE constructors (
  constructorId  INT PRIMARY KEY,
  constructorRef VARCHAR(50),
  name           VARCHAR(100),
  nationality    VARCHAR(50)
);

CREATE TABLE circuits (
  circuitId  INT PRIMARY KEY,
  circuitRef VARCHAR(50),
  name       VARCHAR(100),
  location   VARCHAR(100),
  country    VARCHAR(50)
);

CREATE TABLE races (
  raceId    INT PRIMARY KEY,
  year      INT,
  round     INT,
  circuitId INT,
  name      VARCHAR(100),
  date      DATE,
  FOREIGN KEY (circuitId) REFERENCES circuits(circuitId)
);

CREATE TABLE results (
  resultId      INT PRIMARY KEY,
  raceId        INT,
  driverId      INT,
  constructorId INT,
  grid          INT,
  position      INT NULL,  -- NULL when the driver did not finish
  points        FLOAT,
  statusId      INT,
  FOREIGN KEY (raceId) REFERENCES races(raceId),
  FOREIGN KEY (driverId) REFERENCES drivers(driverId),
  FOREIGN KEY (constructorId) REFERENCES constructors(constructorId),
  INDEX idx_results_race_driver (raceId, driverId)
);

CREATE TABLE pit_stops (
  raceId       INT,
  driverId     INT,
  stop         INT,
  lap          INT,
  time         VARCHAR(20),
  duration     VARCHAR(10),
  milliseconds INT,
  PRIMARY KEY (raceId, driverId, stop),
  FOREIGN KEY (raceId) REFERENCES races(raceId),
  FOREIGN KEY (driverId) REFERENCES drivers(driverId)
);
