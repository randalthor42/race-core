import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, uniqueId, resolveId, isValidId } from '../../src/entities/ids.js';
import { findById, getById, insert, replace, remove, sortBy, idSet } from '../../src/entities/collection.js';
import { addTeam, updateTeam, listTeams, lookupTeam, DEFAULT_TEAM_COLOUR } from '../../src/entities/teams.js';
import { addCarClass, listCarClasses, lookupCarClass } from '../../src/entities/cars.js';
import { addTrack, updateTrack, listTracks, trackLabel, lengthKm } from '../../src/entities/tracks.js';
import { ValidationError, ConflictError, NotFoundError } from '../../src/util/errors.js';

describe('ids', () => {
  const slugs = [
    ['Northfield Circuit', 'northfield-circuit'],
    ['  Lake  Varra  ', 'lake-varra'],
    ['Équipe Rouge', 'equipe-rouge'],
    ['Smith & Sons', 'smith-and-sons'],
    ['GT3', 'gt3'],
    ['---', ''],
  ];
  for (const [name, slug] of slugs) {
    test(`slugify("${name}") = "${slug}"`, () => assert.equal(slugify(name), slug));
  }
  test('slugify truncates without a trailing dash', () => {
    const s = slugify('a'.repeat(10) + ' ' + 'b'.repeat(50), { max: 11 });
    assert.equal(s, 'aaaaaaaaaa');
  });
  test('slugify of non-strings is empty', () => assert.equal(slugify(5), ''));
  test('uniqueId adds a counter', () => {
    assert.equal(uniqueId('a', []), 'a');
    assert.equal(uniqueId('a', ['a']), 'a-2');
    assert.equal(uniqueId('a', new Set(['a', 'a-2'])), 'a-3');
    assert.throws(() => uniqueId('', []), ValidationError);
  });
  test('resolveId validates explicit ids and reports clashes', () => {
    assert.deepEqual(resolveId('my-id', 'x', []), { id: 'my-id', clash: false });
    assert.deepEqual(resolveId('my-id', 'x', ['my-id']), { id: 'my-id', clash: true });
    assert.deepEqual(resolveId(undefined, 'My Name', ['my-name']), { id: 'my-name-2', clash: false });
    assert.throws(() => resolveId('Bad Id', 'x', []), ValidationError);
  });
  test('isValidId', () => {
    assert.equal(isValidId('ok'), true);
    assert.equal(isValidId('No'), false);
  });
});

describe('collection helpers', () => {
  const list = [
    { id: 'b', n: 2 },
    { id: 'a', n: 1 },
  ];
  test('find / get', () => {
    assert.equal(findById(list, 'a').n, 1);
    assert.equal(findById(list, 'z'), undefined);
    assert.throws(() => getById(list, 'z', 'Thing'), NotFoundError);
  });
  test('insert rejects duplicates and does not mutate', () => {
    const out = insert(list, { id: 'c' });
    assert.equal(out.length, 3);
    assert.equal(list.length, 2);
    assert.throws(() => insert(list, { id: 'a' }), ConflictError);
  });
  test('replace and remove', () => {
    assert.equal(replace(list, { id: 'a', n: 9 }).find((x) => x.id === 'a').n, 9);
    assert.throws(() => replace(list, { id: 'z' }), NotFoundError);
    assert.deepEqual(
      remove(list, 'a').map((x) => x.id),
      ['b'],
    );
    assert.throws(() => remove(list, 'z'), NotFoundError);
  });
  test('sortBy is stable on id', () => {
    const items = [
      { id: 'c', k: 1 },
      { id: 'a', k: 1 },
      { id: 'b', k: 0 },
    ];
    assert.deepEqual(
      sortBy(items, (x) => x.k).map((x) => x.id),
      ['b', 'a', 'c'],
    );
  });
  test('idSet', () => assert.deepEqual([...idSet(list)], ['b', 'a']));
});

describe('teams', () => {
  test('add with default colour', () => {
    const { teams, team } = addTeam([], { name: 'Kestrel Motorsport' });
    assert.deepEqual(team, { id: 'kestrel-motorsport', name: 'Kestrel Motorsport', colour: DEFAULT_TEAM_COLOUR });
    assert.equal(teams.length, 1);
  });
  test('colour is validated and lower-cased', () => {
    assert.equal(addTeam([], { name: 'A', colour: '#AABBCC' }).team.colour, '#aabbcc');
    assert.throws(() => addTeam([], { name: 'A', colour: 'red' }), ValidationError);
  });
  test('duplicate names are rejected', () => {
    const { teams } = addTeam([], { name: 'Kestrel' });
    assert.throws(() => addTeam(teams, { name: 'kestrel', id: 'other' }), ConflictError);
    assert.throws(() => addTeam(teams, { name: 'Other', id: 'kestrel' }), ConflictError);
  });
  test('update, list and lookup', () => {
    let { teams } = addTeam([], { name: 'Zeta Racing' });
    ({ teams } = addTeam(teams, { name: 'Alpha Works' }));
    ({ teams } = updateTeam(teams, 'zeta-racing', { colour: '#000000' }));
    assert.equal(lookupTeam(teams, 'zeta-racing').colour, '#000000');
    assert.equal(lookupTeam(teams, 'ALPHA WORKS').id, 'alpha-works');
    assert.equal(lookupTeam(teams, ''), undefined);
    assert.equal(lookupTeam(teams, null), undefined);
    assert.deepEqual(
      listTeams(teams).map((t) => t.id),
      ['alpha-works', 'zeta-racing'],
    );
  });
  test('rejects non-objects and missing names', () => {
    assert.throws(() => addTeam([], null), ValidationError);
    assert.throws(() => addTeam([], {}), ValidationError);
  });
});

describe('car classes', () => {
  test('add, list, lookup', () => {
    let { classes } = addCarClass([], { name: 'GT3' });
    ({ classes } = addCarClass(classes, { name: 'GT4' }));
    assert.deepEqual(
      listCarClasses(classes).map((c) => c.id),
      ['gt3', 'gt4'],
    );
    assert.equal(lookupCarClass(classes, 'gt4').name, 'GT4');
    assert.equal(lookupCarClass(classes, 'GT3').id, 'gt3');
    assert.equal(lookupCarClass(classes, 'LMP2'), undefined);
    assert.throws(() => addCarClass(classes, { name: 'X', id: 'gt3' }), ConflictError);
    assert.throws(() => addCarClass([], { name: '' }), ValidationError);
    assert.throws(() => addCarClass([], 'GT3'), ValidationError);
  });
});

describe('tracks', () => {
  test('add with default layout', () => {
    const { track } = addTrack([], { name: 'Northfield Circuit', lengthM: '4200' });
    assert.deepEqual(track, {
      id: 'northfield-circuit',
      name: 'Northfield Circuit',
      layout: 'Grand Prix',
      lengthM: 4200,
      sectors: null,
    });
  });
  test('non-default layout goes into the id', () => {
    const { track } = addTrack([], { name: 'Northfield Circuit', layout: 'National', lengthM: 2900 });
    assert.equal(track.id, 'northfield-circuit-national');
    assert.equal(trackLabel(track), 'Northfield Circuit (National)');
  });
  test('length limits', () => {
    assert.throws(() => addTrack([], { name: 'Tiny', lengthM: 100 }), ValidationError);
    assert.throws(() => addTrack([], { name: 'Huge', lengthM: 40000 }), ValidationError);
    assert.throws(() => addTrack([], { name: 'None' }), ValidationError);
  });
  test('update, list, label, km', () => {
    let { tracks } = addTrack([], { name: 'Varra Ring', lengthM: 3600 });
    ({ tracks } = addTrack(tracks, { name: 'Ashby Park', lengthM: 2500 }));
    ({ tracks } = updateTrack(tracks, 'varra-ring', { lengthM: 3650 }));
    const listed = listTracks(tracks);
    assert.deepEqual(
      listed.map((t) => t.id),
      ['ashby-park', 'varra-ring'],
    );
    assert.equal(listed[1].lengthM, 3650);
    assert.equal(trackLabel(listed[0]), 'Ashby Park');
    assert.equal(trackLabel(null), '');
    assert.equal(lengthKm(listed[1]), 3.65);
  });
  test('duplicate explicit id is a conflict', () => {
    const { tracks } = addTrack([], { name: 'A Track', lengthM: 3000 });
    assert.throws(() => addTrack(tracks, { name: 'B', id: 'a-track', lengthM: 3000 }), ConflictError);
  });
});
