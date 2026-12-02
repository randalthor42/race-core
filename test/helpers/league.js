// Small hand-made league used by service, import and CLI tests.
// All names are made up.

import { createMemoryContext } from '../../src/services/context.js';
import { fixedClock } from '../../src/util/clock.js';

export const DRIVERS = [
  { name: 'Ada Quill', number: 7, country: 'GB' },
  { name: 'Bo Tran', number: 8, country: 'NZ' },
  { name: 'Cy Marlow', number: 9, country: 'CA' },
  { name: 'Dee Okafor', number: 10, country: 'NG' },
  { name: 'Eli Varga', number: 11, country: 'HU' },
];

export const ENTRY_CSV = [
  'driver,team,class,car_number',
  'Ada Quill,Kestrel Motorsport,GT3,7',
  'Bo Tran,Kestrel Motorsport,GT3,8',
  'Cy Marlow,Lumen Racing,GT3,9',
  'Dee Okafor,Lumen Racing,GT3,10',
  'Eli Varga,,GT3,11',
  '',
].join('\n');

export const RACE1_CSV = [
  'pos,car,status,laps,time,best_lap,laps_led,grid',
  '1,7,finished,20,35:12.345,1:44.100,15,2',
  '2,8,finished,20,+3.210,1:44.050,5,1',
  '3,10,finished,19,+1 Lap,1:45.900,,5',
  '4,9,dnf,9,,1:45.000,,3',
  '5,11,dns,0,,,,4',
  '',
].join('\n');

export const RACE2_CSV = [
  'pos,car,status,laps,time,best_lap,laps_led,grid',
  '1,8,finished,20,35:01.000,1:43.900,20,1',
  '2,9,finished,20,+0.500,1:44.000,,2',
  '3,7,finished,20,+12.000,1:44.300,,3',
  '4,11,finished,20,+20.000,1:45.100,,5',
  '5,10,dsq,20,+15.000,1:44.700,,4',
  '',
].join('\n');

/** Memory context with drivers, teams, a class, two tracks, a season with two rounds and an entry list. */
export async function buildLeague({ withResults = false } = {}) {
  const ctx = await createMemoryContext({ clock: fixedClock('2026-03-10T12:00:00Z') });
  const s = ctx.services;
  for (const d of DRIVERS) await s.entities.addDriver(d);
  await s.entities.addTeam({ name: 'Kestrel Motorsport', colour: '#1e90ff' });
  await s.entities.addTeam({ name: 'Lumen Racing', colour: '#ff8800' });
  await s.entities.addCarClass({ name: 'GT3' });
  await s.entities.addTrack({ name: 'Northfield Circuit', lengthM: 4200 });
  await s.entities.addTrack({ name: 'Lake Varra Ring', lengthM: 3600 });
  await s.leagues.createLeague({ name: 'Evening Cup' });
  await s.leagues.createSeason({ leagueId: 'evening-cup', year: 2026 });
  await s.leagues.addRound('evening-cup-2026', {
    trackId: 'northfield-circuit',
    date: '2026-03-01',
    sessions: 'qualifying,race',
    raceLaps: 20,
  });
  await s.leagues.addRound('evening-cup-2026', { trackId: 'lake-varra-ring', date: '2026-03-15', raceLaps: 20 });
  await s.leagues.importEntryListCsv('evening-cup-2026', ENTRY_CSV);
  if (withResults) {
    await s.results.importCsv('evening-cup-2026-r1-race', RACE1_CSV);
    await s.results.importCsv('evening-cup-2026-r2-race', RACE2_CSV);
  }
  return ctx;
}
