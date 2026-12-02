import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDriver,
  updateDriver,
  listDrivers,
  lookupDriver,
  deriveShortName,
  validateDriverInput,
} from '../../src/entities/drivers.js';
import { ValidationError, ConflictError, NotFoundError } from '../../src/util/errors.js';

describe('deriveShortName', () => {
  const cases = [
    ['Mara Okonkwo-Vale', 'OKO'],
    ['Tomas Lindqvist', 'LIN'],
    ['Jo Ng', 'NGX'],
    ['Ren', 'REN'],
    ['Élodie Brisac', 'BRI'],
  ];
  for (const [name, code] of cases) {
    test(`${name} -> ${code}`, () => assert.equal(deriveShortName(name), code));
  }
});

describe('validateDriverInput', () => {
  test('normalises fields', () => {
    assert.deepEqual(validateDriverInput({ name: ' Ada Quill ', shortName: 'qui', number: '7', country: 'gb' }), {
      name: 'Ada Quill',
      shortName: 'QUI',
      number: 7,
      country: 'GB',
    });
  });
  test('reports every problem', () => {
    try {
      validateDriverInput({ shortName: 'TOOLONG', number: 1000, country: 'GBR' });
      assert.fail('should throw');
    } catch (err) {
      assert.ok(err instanceof ValidationError);
      assert.deepEqual(
        err.details.problems.map((p) => p.field),
        ['name', 'shortName', 'number', 'country'],
      );
    }
  });
  test('partial mode allows a missing name', () => {
    assert.deepEqual(validateDriverInput({ number: 3 }, { partial: true }), { number: 3 });
  });
  test('rejects non-objects', () => {
    assert.throws(() => validateDriverInput('x'), ValidationError);
  });
});

describe('addDriver', () => {
  test('creates a driver with derived id and code', () => {
    const { drivers, driver } = addDriver([], { name: 'Ada Quill', number: 7, country: 'GB' });
    assert.deepEqual(driver, {
      id: 'ada-quill',
      name: 'Ada Quill',
      shortName: 'QUI',
      number: 7,
      country: 'GB',
      active: true,
    });
    assert.equal(drivers.length, 1);
  });
  test('same name gets a numbered id', () => {
    const first = addDriver([], { name: 'Ada Quill' });
    const second = addDriver(first.drivers, { name: 'Ada Quill' });
    assert.equal(second.driver.id, 'ada-quill-2');
  });
  test('optional fields default to null', () => {
    const { driver } = addDriver([], { name: 'Bo Tran' });
    assert.equal(driver.number, null);
    assert.equal(driver.country, null);
  });
  test('car numbers are unique among active drivers', () => {
    const { drivers } = addDriver([], { name: 'Ada Quill', number: 7 });
    assert.throws(() => addDriver(drivers, { name: 'Bo Tran', number: 7 }), ConflictError);
    const retired = updateDriver(drivers, 'ada-quill', { active: false }).drivers;
    assert.equal(addDriver(retired, { name: 'Bo Tran', number: 7 }).driver.number, 7);
  });
  test('explicit id clash is a conflict', () => {
    const { drivers } = addDriver([], { name: 'Ada Quill' });
    assert.throws(() => addDriver(drivers, { name: 'Other', id: 'ada-quill' }), ConflictError);
  });
});

describe('updateDriver', () => {
  const base = addDriver(addDriver([], { name: 'Ada Quill', number: 7 }).drivers, { name: 'Bo Tran', number: 8 })
    .drivers;
  test('patches fields', () => {
    const { driver } = updateDriver(base, 'bo-tran', { shortName: 'BTR', country: 'nz' });
    assert.equal(driver.shortName, 'BTR');
    assert.equal(driver.country, 'NZ');
    assert.equal(driver.name, 'Bo Tran');
  });
  test('number clash is a conflict, keeping own number is fine', () => {
    assert.throws(() => updateDriver(base, 'bo-tran', { number: 7 }), ConflictError);
    assert.equal(updateDriver(base, 'bo-tran', { number: 8 }).driver.number, 8);
  });
  test('unknown driver', () => {
    assert.throws(() => updateDriver(base, 'nobody', { number: 1 }), NotFoundError);
  });
});

describe('listDrivers and lookupDriver', () => {
  let drivers = [];
  for (const input of [
    { name: 'Zia Marlow', number: 4 },
    { name: 'Ada Quill', number: 7 },
    { name: 'Bo Tran', number: 8, active: false },
    { name: 'Cy Quinlan', number: 9 },
  ]) {
    drivers = addDriver(drivers, input).drivers;
  }
  test('sorted by name', () => {
    assert.deepEqual(
      listDrivers(drivers).map((d) => d.name),
      ['Ada Quill', 'Bo Tran', 'Cy Quinlan', 'Zia Marlow'],
    );
  });
  test('active filter', () => {
    assert.equal(listDrivers(drivers, { active: true }).length, 3);
    assert.deepEqual(
      listDrivers(drivers, { active: false }).map((d) => d.id),
      ['bo-tran'],
    );
  });
  test('lookup by id, name and unique short name', () => {
    assert.equal(lookupDriver(drivers, 'ada-quill').name, 'Ada Quill');
    assert.equal(lookupDriver(drivers, 'zia marlow').id, 'zia-marlow');
    assert.equal(lookupDriver(drivers, 'mar').id, 'zia-marlow');
    assert.equal(lookupDriver(drivers, 'TRA').id, 'bo-tran');
  });
  test('ambiguous short names do not match', () => {
    // Ada Quill (QUI) and Cy Quinlan (QUI) share a code.
    assert.equal(lookupDriver(drivers, 'QUI'), undefined);
  });
  test('blank refs give undefined', () => {
    assert.equal(lookupDriver(drivers, ''), undefined);
    assert.equal(lookupDriver(drivers, null), undefined);
    assert.equal(lookupDriver(drivers, 'nobody'), undefined);
  });
});
