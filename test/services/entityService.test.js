import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryContext, createContext } from '../../src/services/context.js';
import { loadConfig } from '../../src/config.js';
import { ConflictError, NotFoundError, ValidationError } from '../../src/util/errors.js';
import { withTempDir } from '../helpers/tmp.js';
import { join } from 'node:path';

describe('entity service', () => {
  test('drivers: add, update, list, get', async () => {
    const { services } = await createMemoryContext();
    await services.entities.addDriver({ name: 'Ada Quill', number: 7 });
    await services.entities.addDriver({ name: 'Bo Tran', number: 8 });
    const updated = await services.entities.updateDriver('bo-tran', { country: 'nz' });
    assert.equal(updated.country, 'NZ');
    assert.deepEqual(
      services.entities.listDrivers().map((d) => d.id),
      ['ada-quill', 'bo-tran'],
    );
    assert.equal(services.entities.getDriver('ada-quill').number, 7);
    assert.throws(() => services.entities.getDriver('nobody'), NotFoundError);
    await assert.rejects(services.entities.addDriver({ name: 'Cy', number: 7 }), ConflictError);
  });
  test('teams, classes, tracks', async () => {
    const { services } = await createMemoryContext();
    await services.entities.addTeam({ name: 'Kestrel Motorsport', colour: '#112233' });
    await services.entities.updateTeam('kestrel-motorsport', { colour: '#445566' });
    assert.equal(services.entities.getTeam('kestrel-motorsport').colour, '#445566');
    assert.equal(services.entities.listTeams().length, 1);
    await services.entities.addCarClass({ name: 'GT3' });
    assert.deepEqual(services.entities.listCarClasses(), [{ id: 'gt3', name: 'GT3' }]);
    await services.entities.addTrack({ name: 'Northfield Circuit', lengthM: 4200 });
    await services.entities.updateTrack('northfield-circuit', { layout: 'Long' });
    assert.equal(services.entities.getTrack('northfield-circuit').layout, 'Long');
    assert.equal(services.entities.listTracks().length, 1);
    await assert.rejects(services.entities.addTrack({ name: 'X' }), ValidationError);
  });
  test('failed writes do not change the store', async () => {
    const { services, store } = await createMemoryContext();
    await assert.rejects(services.entities.addDriver({}), ValidationError);
    assert.deepEqual(store.read().drivers, []);
  });
});

describe('context', () => {
  test('file context opens or creates the store relative to cwd', async () => {
    await withTempDir(async (dir) => {
      const ctx = await createContext({ cwd: dir, storePath: 'data/store.json', config: loadConfig() });
      assert.equal(ctx.store.path, join(dir, 'data', 'store.json'));
      await ctx.services.entities.addTeam({ name: 'Team A' });
      const again = await createContext({ cwd: dir, storePath: 'data/store.json' });
      assert.equal(again.services.entities.listTeams().length, 1);
    });
  });
  test('createStore: false fails on a missing store', async () => {
    await withTempDir(async (dir) => {
      await assert.rejects(createContext({ cwd: dir, storePath: 'nope.json', createStore: false }), NotFoundError);
    });
  });
});

describe('config', () => {
  test('defaults load from config/race-core.json', () => {
    const config = loadConfig();
    assert.equal(config.http.port, 3100);
    assert.equal(config.classification.minLapsPercent, 75);
  });
  test('overrides merge deeply', () => {
    const config = loadConfig({ overrides: { http: { port: 0 } } });
    assert.equal(config.http.port, 0);
    assert.equal(config.http.host, '127.0.0.1');
  });
  test('invalid values are rejected', () => {
    assert.throws(() => loadConfig({ overrides: { classification: { minLapsPercent: 150 } } }), ValidationError);
    assert.throws(() => loadConfig({ overrides: { http: { port: -1 } } }), ValidationError);
    assert.throws(() => loadConfig({ overrides: { storePath: '' } }), ValidationError);
  });
  test('missing config file falls back to built-in defaults', () => {
    const config = loadConfig({ path: join('does', 'not', 'exist.json') });
    assert.equal(config.storePath, 'runtime/race-core.json');
  });
});
