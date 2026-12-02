// Seeded fake league: 1 league, 1 season, 8 rounds, 20 made-up drivers in
// 10 made-up teams, 2 classes, and race results with some DNF/DSQ/DNS.
// Every name here is invented. Same seed -> identical output.
//
// Races are simulated lap by lap so gaps, lapped cars and laps led look
// like a real results sheet. Output is the input files a league admin would
// import (entry list CSV, one results CSV per race) plus the master data.

import { createRng } from '../util/rng.js';
import { formatLapTime } from '../time/laptime.js';
import { toCsv } from '../format/csvOut.js';

export const FIRST_NAMES = Object.freeze([
  'Ada', 'Bram', 'Cass', 'Dario', 'Elin', 'Fenna', 'Gil', 'Hana', 'Ivo', 'Juno', 'Kael', 'Lio', 'Mira',
  'Nils', 'Odette', 'Pax', 'Quin', 'Rhea', 'Soren', 'Tavi', 'Uma', 'Vero', 'Wren', 'Yuki', 'Zane',
]);

export const LAST_NAMES = Object.freeze([
  'Ashgrove', 'Brightwater', 'Coldfell', 'Dunmere', 'Emberly', 'Farrowind', 'Greystock', 'Hollowell',
  'Ironvale', 'Junipero', 'Kestrelle', 'Larkspur', 'Marrowby', 'Northcote', 'Oakhurst', 'Pellinore',
  'Quarrington', 'Rookwood', 'Stormley', 'Thistledown', 'Underhill', 'Valemont', 'Westerly', 'Yarrowby',
]);

export const COUNTRIES = Object.freeze(['GB', 'DE', 'FR', 'NL', 'SE', 'ES', 'IT', 'PL', 'BR', 'AU', 'CA', 'JP', 'NZ', 'FI']);

export const TEAMS = Object.freeze([
  { name: 'Kestrel Motorsport', colour: '#1e90ff', class: 'GT3' },
  { name: 'Lumen Racing', colour: '#ff8800', class: 'GT3' },
  { name: 'Ironvale Works', colour: '#6b6b6b', class: 'GT3' },
  { name: 'Bluecrest Racing', colour: '#0047ab', class: 'GT3' },
  { name: 'Northstar GT', colour: '#c0c0c0', class: 'GT3' },
  { name: 'Copperline Motorsport', colour: '#b87333', class: 'GT3' },
  { name: 'Halcyon Racing', colour: '#40e0d0', class: 'GT4' },
  { name: 'Redfern Speed', colour: '#c41e3a', class: 'GT4' },
  { name: 'Silverbirch Racing', colour: '#e5e4e2', class: 'GT4' },
  { name: 'Tidewater Motorsport', colour: '#2e8b57', class: 'GT4' },
]);

export const TRACKS = Object.freeze([
  { name: 'Northfield Circuit', lengthM: 4200 },
  { name: 'Lake Varra Ring', lengthM: 3600 },
  { name: 'Ashby Park', lengthM: 2500 },
  { name: 'Coldwater Raceway', lengthM: 5100 },
  { name: 'Hollow Ridge', lengthM: 3900 },
  { name: 'Saltmarsh Speedway', lengthM: 2800 },
  { name: 'Pine Hollow Circuit', lengthM: 4600 },
  { name: 'Redcliff Motorpark', lengthM: 3300 },
]);

const CLASS_SLOWDOWN = { GT3: 0, GT4: 0.06 };
const RACE_MINUTES = 40;

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeDrivers(rng, count) {
  const firsts = rng.shuffle(FIRST_NAMES);
  const lasts = rng.shuffle(LAST_NAMES);
  const numbers = rng.shuffle(Array.from({ length: 98 }, (_, i) => i + 2)).slice(0, count);
  return Array.from({ length: count }, (_, i) => ({
    name: `${firsts[i]} ${lasts[i]}`,
    number: numbers[i],
    country: rng.pick(COUNTRIES),
    skill: rng.normal(0, 0.008),
  }));
}

/**
 * Simulate one race. entrants: [{ key, pace (ms/lap), grid }].
 * Returns rows sorted the way a results sheet lists them.
 */
export function simulateRace(rng, entrants, laps, { dnfChance = 0.07, dsqChance = 0.015, dnsChance = 0.01 } = {}) {
  const cars = entrants.map((e) => {
    const roll = rng.next();
    let fate = 'run';
    if (roll < dnsChance) fate = 'dns';
    else if (roll < dnsChance + dnfChance) fate = 'dnf';
    else if (roll < dnsChance + dnfChance + dsqChance) fate = 'dsq';
    const stopLap = fate === 'dnf' ? rng.int(1, laps - 1) : null;
    return { ...e, fate, stopLap, cum: [0], best: Infinity };
  });

  // lap-by-lap cumulative times; the start costs time by grid slot
  for (let lap = 1; lap <= laps; lap++) {
    for (const car of cars) {
      if (car.fate === 'dns' || (car.stopLap !== null && lap > car.stopLap)) continue;
      let t = Math.round(car.pace * (1 + rng.normal(0, 0.004)));
      if (lap === 1) t += 2500 + car.grid * 350;
      car.best = Math.min(car.best, lap === 1 ? Infinity : t);
      car.cum.push(car.cum[car.cum.length - 1] + t);
    }
  }

  const runners = cars.filter((c) => c.fate !== 'dns' && c.stopLap === null);
  const leaderFinish = Math.min(...runners.map((c) => c.cum[laps]));
  const lapsLed = new Map(cars.map((c) => [c.key, 0]));
  for (let lap = 1; lap <= laps; lap++) {
    let leader = null;
    for (const c of cars) {
      if (c.cum.length <= lap) continue;
      if (!leader || c.cum[lap] < leader.cum[lap]) leader = c;
    }
    if (leader) lapsLed.set(leader.key, lapsLed.get(leader.key) + 1);
  }

  return cars.map((c) => {
    let lapsDone = 0;
    if (c.fate !== 'dns') {
      const available = c.cum.length - 1;
      for (let k = 1; k <= available; k++) {
        if (c.cum[k - 1] < leaderFinish) lapsDone = k;
      }
    }
    const finished = c.fate === 'run' || c.fate === 'dsq';
    return {
      key: c.key,
      grid: c.grid,
      status: c.fate === 'run' ? 'finished' : c.fate,
      laps: lapsDone,
      totalMs: finished ? c.cum[lapsDone] : null,
      bestMs: Number.isFinite(c.best) ? c.best : null,
      lapsLed: lapsLed.get(c.key),
    };
  });
}

const STATUS_TEXT = { finished: 'Finished', dnf: 'DNF', dsq: 'DSQ', dns: 'DNS' };

/** Results sheet CSV with P1 total time and gaps for the rest. */
export function raceSheetCsv(rows, carOf) {
  const order = rows.slice().sort((a, b) => {
    const rank = (r) => (r.status === 'dsq' ? 1 : r.status === 'dns' ? 2 : 0);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (b.laps !== a.laps) return b.laps - a.laps;
    const fa = a.status === 'finished' ? 0 : 1;
    const fb = b.status === 'finished' ? 0 : 1;
    if (fa !== fb) return fa - fb;
    return (a.totalMs ?? Infinity) - (b.totalMs ?? Infinity) || a.grid - b.grid;
  });
  const winner = order[0];
  const lines = order.map((r, i) => {
    let time = '';
    if (r.status === 'finished') {
      if (r === winner) time = formatLapTime(r.totalMs);
      else if (r.laps < winner.laps) time = r.laps === winner.laps - 1 ? '+1 Lap' : `+${winner.laps - r.laps} Laps`;
      else time = `+${formatLapTime(r.totalMs - winner.totalMs, { compact: true })}`;
    }
    const car = carOf(r.key);
    return {
      pos: i + 1,
      car: car.number,
      driver: car.name,
      status: STATUS_TEXT[r.status],
      laps: r.laps,
      time,
      best_lap: r.bestMs === null ? '' : formatLapTime(r.bestMs),
      laps_led: r.lapsLed || '',
      grid: r.grid,
    };
  });
  return toCsv(['pos', 'car', 'driver', 'status', 'laps', 'time', 'best_lap', 'laps_led', 'grid'], lines);
}

/**
 * Generate the sample league. Returns plain data:
 * { league, season, classes, teams, tracks, drivers, rounds, entryCsv, races: [{ round, csv }] }
 */
export function generateLeague({ seed = 42, driverCount = 20, roundCount = 8 } = {}) {
  if (driverCount !== TEAMS.length * 2) throw new RangeError(`driverCount must be ${TEAMS.length * 2} (two per team)`);
  if (roundCount < 1 || roundCount > TRACKS.length) throw new RangeError(`roundCount must be 1-${TRACKS.length}`);
  const rng = createRng(seed);
  const drivers = makeDrivers(rng, driverCount);
  const entries = drivers.map((d, i) => {
    const team = TEAMS[Math.floor(i / 2)];
    return { driver: d.name, team: team.name, class: team.class, car_number: d.number };
  });
  const byName = new Map(drivers.map((d, i) => [d.name, { ...d, team: TEAMS[Math.floor(i / 2)] }]));
  const tracks = rng.shuffle(TRACKS).slice(0, roundCount);
  const rounds = tracks.map((t, i) => ({ number: i + 1, track: t.name, date: addDays('2026-03-07', i * 14) }));

  const races = rounds.map((round, i) => {
    const track = tracks[i];
    const baseLap = Math.round((track.lengthM / 44.5) * 1000);
    const laps = Math.max(5, Math.round((RACE_MINUTES * 60000) / baseLap));
    const raceRng = rng.fork(`round-${round.number}`);
    const quali = drivers
      .map((d) => {
        const cls = byName.get(d.name).team.class;
        return { d, q: baseLap * (1 + d.skill + CLASS_SLOWDOWN[cls] + raceRng.normal(0, 0.004)) };
      })
      .sort((a, b) => a.q - b.q);
    const entrants = quali.map(({ d }, idx) => {
      const cls = byName.get(d.name).team.class;
      return {
        key: d.name,
        grid: idx + 1,
        pace: baseLap * (1 + d.skill + CLASS_SLOWDOWN[cls] + raceRng.normal(0, 0.003)),
      };
    });
    const rows = simulateRace(raceRng, entrants, laps);
    return {
      round: round.number,
      laps,
      csv: raceSheetCsv(rows, (key) => byName.get(key)),
    };
  });

  return {
    league: { name: 'Twilight GT Cup', defaultPointsSystem: 'f1-2010' },
    season: { year: 2026, name: 'Twilight GT Cup 2026' },
    classes: [{ name: 'GT3' }, { name: 'GT4' }],
    teams: TEAMS.map((t) => ({ name: t.name, colour: t.colour })),
    tracks: tracks.map((t) => ({ name: t.name, lengthM: t.lengthM })),
    drivers: drivers.map((d) => ({ name: d.name, number: d.number, country: d.country })),
    rounds: rounds.map((r, i) => ({ ...r, laps: races[i].laps })),
    entryCsv: toCsv(['driver', 'team', 'class', 'car_number'], entries),
    races,
  };
}

/**
 * Load generated data into a context through the services, exactly as a
 * user would with the CLI. Returns the season id.
 */
export async function loadLeagueInto(ctx, data) {
  const s = ctx.services;
  for (const c of data.classes) await s.entities.addCarClass(c);
  for (const t of data.teams) await s.entities.addTeam(t);
  for (const t of data.tracks) await s.entities.addTrack(t);
  for (const d of data.drivers) await s.entities.addDriver(d);
  const league = await s.leagues.createLeague(data.league);
  const season = await s.leagues.createSeason({ leagueId: league.id, year: data.season.year, name: data.season.name });
  const trackIds = new Map(s.entities.listTracks().map((t) => [t.name, t.id]));
  for (const r of data.rounds) {
    await s.leagues.addRound(season.id, {
      trackId: trackIds.get(r.track),
      date: r.date,
      number: r.number,
      sessions: 'qualifying,race',
      raceLaps: r.laps,
    });
  }
  await s.leagues.importEntryListCsv(season.id, data.entryCsv, { strict: true });
  for (const race of data.races) {
    await s.results.importCsv(`${season.id}-r${race.round}-race`, race.csv, { strict: true });
  }
  return season.id;
}
