import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';
import { compilePath, createRouter, checkRoute, loadRoutes } from '../../src/http/router.js';
import { resolveStaticPath } from '../../src/http/static.js';
import { toHttpError, errorBody } from '../../src/http/errors.js';
import { NotFoundError } from '../../src/util/errors.js';
import { createMemoryContext } from '../../src/services/context.js';
import { withServer } from '../helpers/http.js';
import { withTempDir } from '../helpers/tmp.js';

describe('router', () => {
  const handler = () => ({});
  test('compilePath', () => {
    const { regex, names } = compilePath('/seasons/:id/rounds');
    assert.deepEqual(names, ['id']);
    assert.deepEqual(regex.exec('/seasons/a-b/rounds').slice(1), ['a-b']);
    assert.ok(regex.test('/seasons/x/rounds/'));
    assert.equal(regex.test('/seasons/x/y/rounds'), false);
    assert.throws(() => compilePath('no-slash'), /must start/);
  });
  test('match with params, HEAD and 405 info', () => {
    const router = createRouter([
      { method: 'GET', path: '/a/:id', handler },
      { method: 'POST', path: '/a/:id', handler },
      { method: 'GET', path: '/b', handler },
    ]);
    assert.deepEqual(router.match('GET', '/a/x%20y').params, { id: 'x y' });
    assert.equal(router.match('HEAD', '/b').route.path, '/b');
    assert.deepEqual(router.match('DELETE', '/a/1'), { allowed: ['GET', 'POST'] });
    assert.equal(router.match('GET', '/c'), null);
  });
  test('route checks', () => {
    assert.throws(() => checkRoute({ method: 'FETCH', path: '/', handler }), /bad method/);
    assert.throws(() => checkRoute({ method: 'GET', handler }), /no path/);
    assert.throws(() => checkRoute({ method: 'GET', path: '/' }), /no handler/);
    assert.throws(() => checkRoute({ method: 'GET', path: '/', handler, body: 'xml' }), /bad body kind/);
    assert.throws(() => createRouter([{ method: 'GET', path: '/x', handler }, { method: 'GET', path: '/x', handler }]), /Duplicate route/);
  });
  test('bundled route files load', async () => {
    const routes = await loadRoutes();
    const keys = routes.map((r) => `${r.method} ${r.path}`);
    for (const k of [
      'GET /health',
      'GET /leagues',
      'POST /leagues',
      'GET /seasons/:id',
      'POST /seasons',
      'GET /seasons/:id/rounds',
      'POST /seasons/:id/rounds',
      'GET /sessions/:id/results',
      'POST /sessions/:id/results',
      'GET /sessions/:id/points',
      'GET /seasons/:id/standings',
      'GET /drivers',
      'GET /teams',
      'GET /tracks',
      'GET /points-systems',
      'POST /telemetry',
      'GET /telemetry/:id/laps',
      'GET /telemetry/:id/summary',
    ]) {
      assert.ok(keys.includes(k), k);
    }
  });
  test('route files must export a list', async () => {
    await withTempDir(async (dir) => {
      await writeFile(join(dir, 'bad.js'), 'export const nope = 1;\n');
      await assert.rejects(loadRoutes(dir), /must export a "routes" list/);
    });
  });
});

describe('static files', () => {
  const root = resolve('public-root');
  test('resolves inside the root only', () => {
    assert.equal(resolveStaticPath(root, '/app.js'), join(root, 'app.js'));
    assert.equal(resolveStaticPath(root, '/css/site.css'), join(root, 'css', 'site.css'));
    assert.equal(resolveStaticPath(root, '/'), root);
    assert.equal(resolveStaticPath(root, '/../secret.txt'), null);
    assert.equal(resolveStaticPath(root, '/%2e%2e/secret.txt'), null);
    assert.equal(resolveStaticPath(root, '/a/..%5c..%5csecret'), null);
    assert.equal(resolveStaticPath(root, '/.gitkeep'), null);
    assert.equal(resolveStaticPath(root, '/%E0%A4%A'), null);
    assert.equal(resolveStaticPath(root, '/a%00b'), null);
  });
  test('serves files from a custom public folder', async () => {
    await withTempDir(async (dir) => {
      await mkdir(join(dir, 'docs'));
      await writeFile(join(dir, 'index.html'), '<h1>race-core</h1>');
      await writeFile(join(dir, 'docs', 'index.html'), 'docs');
      await writeFile(join(dir, 'data.bin'), 'x');
      const ctx = await createMemoryContext();
      await withServer(
        ctx,
        async (api) => {
          let r = await api.get('/');
          assert.equal(r.status, 200);
          assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
          assert.equal(r.raw, '<h1>race-core</h1>');
          r = await api.get('/docs/');
          assert.equal(r.raw, 'docs');
          r = await api.get('/data.bin');
          assert.equal(r.headers.get('content-type'), 'application/octet-stream');
          r = await api.head('/index.html');
          assert.equal(r.status, 200);
          assert.equal(r.raw, '');
          r = await api.get('/missing.css');
          assert.equal(r.status, 404);
          r = await api.post('/index.html', { text: 'x' });
          assert.equal(r.status, 404);
        },
        { publicDir: dir },
      );
    });
  });
});

describe('error mapping', () => {
  test('race errors keep their status and code', () => {
    assert.deepEqual(toHttpError(new NotFoundError('gone', { id: 'x' })), {
      status: 404,
      body: { error: { code: 'not_found', message: 'gone', details: { id: 'x' } } },
    });
  });
  test('unknown errors become a 500 without internals', () => {
    assert.deepEqual(toHttpError(new Error('secret stack')), {
      status: 500,
      body: { error: { code: 'internal', message: 'Internal server error' } },
    });
  });
  test('errors with an httpStatus', () => {
    const err = Object.assign(new Error('teapot'), { httpStatus: 418, code: 'teapot' });
    assert.equal(toHttpError(err).status, 418);
  });
  test('errorBody omits missing details', () => {
    assert.deepEqual(errorBody('x', 'y'), { error: { code: 'x', message: 'y' } });
  });
  test('a crashing handler gives a logged 500', async () => {
    const ctx = await createMemoryContext();
    const logged = [];
    await withServer(
      ctx,
      async (api) => {
        const r = await api.get('/boom');
        assert.equal(r.status, 500);
        assert.equal(r.body.error.code, 'internal');
      },
      {
        routes: [
          {
            method: 'GET',
            path: '/boom',
            handler: () => {
              throw new Error('kaboom');
            },
          },
        ],
        log: (err) => logged.push(err.message),
      },
    );
    assert.deepEqual(logged, ['kaboom']);
  });
});
