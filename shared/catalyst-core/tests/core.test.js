import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import PrebillApiClient from '../src/PrebillApiClient.js';
import { registerCatalogRoutes } from '../src/catalogs.js';
import { sendError, hasMaxDecimals } from '../src/http.js';
import AuthService from '../src/AuthService.js';

const config = { async get() { return { endpoint: 'https://api.example/base/', token: 'SECRETO' }; } };
const httpError = (status, data) => Object.assign(new Error('axios https://api.example/base/x?token=SECRETO'), status ? { response: { status, data } } : {});

test('cliente: token en query, sin doble slash, respuesta JSON', async () => {
    let seen;
    const api = new PrebillApiClient('1', { config, http: { async request(c) { seen = c; return { data: [] }; } } });
    assert.deepEqual(await api.request('get', '/clientes', { params: { a: '1' } }), []);
    assert.equal(seen.url, 'https://api.example/base/clientes');
    assert.deepEqual(seen.params, { a: '1', token: 'SECRETO' });
    assert.equal(seen.headers, undefined);
});

test('cliente: 409 conserva mensaje; 500 se vuelve 502 genérico; red caída en escritura = outcome_unknown', async () => {
    const make = err => new PrebillApiClient('1', { config, http: { async request() { throw err; } } });
    await assert.rejects(make(httpError(409, { error: 'Ya facturado' })).request('patch', '/gastos/1'), e => e.status === 409 && e.message === 'Ya facturado' && !e.outcome_unknown);
    await assert.rejects(make(httpError(500, { error: 'stack interno' })).request('get', '/gastos'), e => e.status === 502 && !/stack/.test(e.message));
    await assert.rejects(make(httpError()).request('post', '/gastos'), e => e.status === 502 && e.outcome_unknown === true && !JSON.stringify(e).includes('SECRETO') && !e.message.includes('SECRETO'));
    await assert.rejects(make(httpError()).request('get', '/gastos'), e => e.outcome_unknown === false);
});

test('cliente: 502/503/504 del proxy en escritura = outcome_unknown; con error JSON de la API no', async () => {
    const make = err => new PrebillApiClient('1', { config, http: { async request() { throw err; } } });
    for (const status of [502, 503, 504]) {
        await assert.rejects(make(httpError(status, '<html>Proxy Error</html>')).request('post', '/prebills/1/estado'), e => e.status === 502 && e.outcome_unknown === true);
        await assert.rejects(make(httpError(status, '<html>Proxy Error</html>')).request('get', '/prebills'), e => e.outcome_unknown === false);
        await assert.rejects(make(httpError(status, { error: 'Books rechazó la factura.' })).request('post', '/prebills/1/estado'), e => e.outcome_unknown === false);
    }
    await assert.rejects(make(httpError(500, { error: 'x' })).request('patch', '/gastos/1'), e => e.outcome_unknown === false);
});

test('hasMaxDecimals: acepta todos los valores con 2 (o 6) decimales y rechaza los que tienen más', () => {
    for (let c = 1; c <= 1000000; c++) assert.ok(hasMaxDecimals(Number((c / 100).toFixed(2))), `rechazó ${c / 100}`);
    for (const v of [1.1, 1.15, 2.2, 0.29, 4.9, 8.05, 1234567.89, 0, 24]) assert.ok(hasMaxDecimals(v), String(v));
    for (const v of [1.001, 0.125, 1 / 3, NaN, Infinity, '1.1', null]) assert.ok(!hasMaxDecimals(v), String(v));
    for (let c = 150000; c <= 250000; c++) assert.ok(hasMaxDecimals(Number((c / 10000).toFixed(4)), 6), `rechazó TC ${c / 10000}`);
    assert.ok(hasMaxDecimals(17.123456, 6)); assert.ok(!hasMaxDecimals(17.1234567, 6));
});

test('cliente: sin conexión configurada responde 503', async () => {
    const api = new PrebillApiClient('1', { config: { async get() { return { endpoint: '', token: '' }; } }, http: {} });
    await assert.rejects(api.request('get', '/clientes'), e => e.status === 503 && e.stage === 'connection');
});

async function serve(catalogs, client) {
    const app = express();
    const calls = [];
    registerCatalogRoutes(app, catalogs, { createClient: org => ({ async request(method, path, opts) { calls.push({ org, method, path, params: opts.params }); return client(); } }) });
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    return { base, calls, close: () => server.close() };
}

test('catálogos: lista blanca, organización numérica y filtros permitidos', async () => {
    const s = await serve({ clientes: [], gastos: ['proyecto_id', 'todos'] }, () => [{ id: 1 }]);
    try {
        let r = await fetch(`${s.base}/636939444/clientes?extra=1`);
        assert.equal(r.status, 200); assert.deepEqual(await r.json(), [{ id: 1 }]);
        assert.deepEqual(s.calls[0], { org: '636939444', method: 'get', path: '/clientes', params: {} });

        r = await fetch(`${s.base}/636939444/gastos?proyecto_id=18&todos&abogado_id=3`);
        assert.deepEqual(s.calls[1].params, { proyecto_id: '18', todos: '' });

        r = await fetch(`${s.base}/636939444/prebills`);
        assert.equal(r.status, 404);
        r = await fetch(`${s.base}/abc/clientes`);
        assert.equal(r.status, 400);
        r = await fetch(`${s.base}/1/gastos?proyecto_id=1%26token%3Dx`);
        assert.equal(r.status, 400);
        assert.equal(s.calls.length, 2);
    } finally { s.close(); }
});

test('catálogos: los errores siguen el contrato { error, stage, outcome_unknown }', async () => {
    const s = await serve({ clientes: [] }, () => { throw Object.assign(new Error('Faltan parámetros de conexión'), { status: 503, stage: 'connection', outcome_unknown: false }); });
    const original = console.error; console.error = () => {};
    try {
        const r = await fetch(`${s.base}/1/clientes`);
        assert.equal(r.status, 503);
        assert.deepEqual(await r.json(), { error: 'Faltan parámetros de conexión', stage: 'connection', outcome_unknown: false });
    } finally { s.close(); console.error = original; }
});

test('sendError oculta el mensaje de un 500', () => {
    const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    const original = console.error; console.error = () => {};
    sendError(res, new Error('TypeError interno'), 'Error interno.');
    console.error = original;
    assert.equal(res.code, 500); assert.equal(res.body.error, 'Error interno.');
});

test('auth: Books rechaza el token (401 o código 57) → pide uno forzado a /f/<org> y reintenta una sola vez', async () => {
    const make = () => { const urls = []; let n = 0; return { urls, auth: new AuthService('636939444', { http: async c => { urls.push(c.url); return { data: { access_token: `t${++n}` } }; } }) }; };
    const rejected = [Object.assign(new Error('401'), { response: { status: 401, data: {} } }), Object.assign(new Error('57'), { response: { status: 400, data: { code: 57 } } })];
    for (const err of rejected) {
        const { urls, auth } = make(); const seen = [];
        assert.equal(await auth.withToken(async t => { seen.push(t); if (seen.length === 1) throw err; return 'ok'; }), 'ok');
        assert.deepEqual(seen, ['t1', 't2']);
        assert.deepEqual(urls, ['https://donatello.aptuslegal.app/oauth/token/636939444', 'https://donatello.aptuslegal.app/oauth/token/f/636939444']);
    }
    // Solo un reintento: si el token forzado también se rechaza, sale el error.
    { const { urls, auth } = make(); await assert.rejects(auth.withToken(async () => { throw rejected[0]; }), e => e === rejected[0]); assert.equal(urls.length, 2); }
    // Otros errores no reintentan.
    { const { urls, auth } = make(); const err = Object.assign(new Error('500'), { response: { status: 500, data: {} } }); await assert.rejects(auth.withToken(async () => { throw err; }), e => e === err); assert.equal(urls.length, 1); }
});
