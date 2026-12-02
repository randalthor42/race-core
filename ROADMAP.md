# Roadmap

v1 is a solid base: league structure, result imports, race classification, points per race from a position
table, simple season standings (points, then wins), and basic telemetry (laps, validity, session summary).
The features below are planned and **not built yet**. Each group is independent of the others and builds only
on what v1 already has.

## A. Championship scoring
- Points bonuses: pole position, fastest lap (with an optional top-10 rule), laps led and most laps led
- Finish-percentage rules (half points, no points below a distance)
- Participation points
- Configurable tie-break order (countback and others)
- Standings after each round
- Per-season scoring configuration with validation
- CLI, API, CSV and JSON output for all of the above

## B. Stewarding and season rules
- Time penalties that re-order results
- Grid penalties carried to the next round
- Penalty points with a race-ban threshold
- Post-race disqualification
- Appeal history and an audit log of changes
- Drop the worst N rounds
- Reserve drivers
- Non-scoring and double-points rounds
- "Who can still win the title"
- Standings recomputed after every change

## C. Teams, classes and race formats
- Team championship (best N cars per round)
- Driver transfers mid-season
- Multi-class races classified and scored separately
- Reverse-grid sprint races
- Heat races feeding a final
- Qualifying-based grids
- Success ballast and balance of performance

## D. Telemetry analysis
- Sector split points per track and sector times
- Theoretical best lap
- Consistency (spread, standard deviation)
- Stint pace and pace drop-off
- Lap comparison: delta by distance, where time is gained or lost, braking points and top-speed points
- CLI and API for all of the above

## E. Race strategy simulator
- Stint pace and tyre-wear model from lap times
- Fuel per lap from telemetry
- Pit-loss time
- Compare 1-, 2- and 3-stop strategies for a race length
- Safety-car and caution what-ifs
- Fuel-saving trade-offs
- Strategy report

## F. League website and season report
- Web pages served from `/public`: standings, round results, driver pages
- Sorting and filtering, empty and error states
- Printable season report (HTML, optionally PDF) with a results grid and statistics

## G. Telemetry web viewer
- Session and lap list
- SVG lap-time chart
- Speed, throttle and brake traces from the raw samples
- Overlay of two laps with the delta between them
- A JSON telemetry import format

## H. Data import and backup
- JSON results format
- Column-mapping profiles for results CSVs
- Dry run with a diff against the stored results
- Duplicate and conflict detection on import
- Full league export and import (backup and restore) with version checks

## Not planned
- Reading any specific sim's proprietary telemetry format (race-core has its own documented CSV)
- Network access of any kind
