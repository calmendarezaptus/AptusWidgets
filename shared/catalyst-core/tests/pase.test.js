import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import { LLAVES_PUBLICAS, modoDe, firmarPase, leerPase, verificarPase, usarPase, encabezadosUsuario, revisarPertenencia, _olvidarPertenencias } from '../src/pase.js';
import PrebillApiClient from '../src/PrebillApiClient.js';

// Llave de prueba: se registra como kid "test" (la real k1 solo vive en el .env de aptus_settings_services).
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
LLAVES_PUBLICAS.test = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
const privada = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
const datos = { org: '636939444', uid: '123', email: 'a@b.mx', nombre: 'Ana Pérez', rol: 'admin' };
const pase = (d = datos, ahora) => firmarPase(d, { privada, kid: 'test', ahora });

test('pase: firma válida, alterada, vencida, sin llave y basura', () => {
    const p = pase();
    const r = leerPase(p);
    assert.equal(r.ok, true);
    assert.equal(r.pase.uid, '123');
    assert.equal(r.pase.exp - r.pase.iat, 8 * 3600);
    const [c, f] = p.split('.');
    const otro = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(c, 'base64url')), org: '897463505' })).toString('base64url');
    assert.equal(leerPase(`${otro}.${f}`).motivo, 'firma');
    assert.equal(leerPase(pase(datos, Date.now() - 9 * 3600 * 1000)).motivo, 'vencido');
    const ajena = crypto.generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
    assert.equal(leerPase(firmarPase(datos, { privada: ajena, kid: 'test' })).motivo, 'firma');
    assert.equal(leerPase(firmarPase(datos, { privada, kid: 'nadie' })).motivo, 'llave');
    for (const x of [undefined, '', 'a.b.c', 'x'.repeat(3000), '%%%.%%%']) assert.equal(leerPase(x).ok, false);
    assert.equal(leerPase(pase({ ...datos, uid: 'abc' })).motivo, 'formato');
});

// Servidor de prueba con el middleware y una ruta que devuelve el usuario visto.
async function servidor(opciones) {
    const app = express();
    usarPase(app, opciones);
    app.get('/:organizationId/datos', (req, res) => res.json({ ok: true, h: encabezadosUsuario() }));
    const s = app.listen(0);
    await new Promise(r => s.once('listening', r));
    const base = `http://127.0.0.1:${s.address().port}`;
    const get = async (ruta, p) => { const r = await fetch(base + ruta, { headers: p ? { 'X-Aptus-Pase': p } : {} }); const t = await r.text(); let body; try { body = JSON.parse(t) } catch { body = t } return { status: r.status, body }; };
    return { get, cerrar: () => s.close() };
}

test('middleware: observar deja pasar y registra; apagado no registra', async () => {
    const logs = [];
    const s = await servidor({ modo: 'observar', orgs: '*', log: (...a) => logs.push(a) });
    try {
        assert.equal((await s.get('/636939444/datos')).status, 200);
        assert.equal(logs.length, 1);
        assert.equal(logs[0][1].motivo, 'sin_pase');
        const ok = await s.get('/636939444/datos', pase());
        assert.equal(ok.body.h['X-Aptus-Usuario-Id'], '123');
        assert.equal(decodeURIComponent(ok.body.h['X-Aptus-Usuario-Nombre']), 'Ana Pérez');
        assert.equal((await s.get('/897463505/datos', pase())).status, 200);
        assert.equal(logs.at(-1)[1].motivo, 'otra_org');
        const yo = await s.get('/636939444/auth/yo', pase());
        assert.equal(yo.body.usuario.email, 'a@b.mx');
        assert.equal((await s.get('/636939444/auth/yo')).body.usuario, null);
        assert.ok(!JSON.stringify(logs).includes('.'), 'el log no lleva el pase');
    } finally { s.cerrar(); }
    const logs2 = [];
    const s2 = await servidor({ modo: 'apagado', log: (...a) => logs2.push(a) });
    try { assert.equal((await s2.get('/636939444/datos')).status, 200); assert.equal(logs2.length, 0); } finally { s2.cerrar(); }
});

test('middleware: exigir solo en las organizaciones listadas; 401, 403 y pertenencia', async () => {
    const activos = new Set(['123']);
    const s = await servidor({ modo: 'exigir', orgs: '*', exigirOrgs: '636939444', log: () => {}, pertenencia: async (org, uid) => activos.has(uid) });
    try {
        const sin = await s.get('/636939444/datos');
        assert.equal(sin.status, 401);
        assert.deepEqual(sin.body, { error: 'Entra con Zoho para continuar.', stage: 'auth', outcome_unknown: false });
        assert.equal((await s.get('/636939444/datos', 'basura.basura')).status, 401);
        assert.equal((await s.get('/636939444/datos', pase())).status, 200);
        assert.equal((await s.get('/636939444/datos', pase({ ...datos, uid: '999' }))).body.stage, 'auth');
        assert.equal((await s.get('/636939444/datos', pase({ ...datos, uid: '999' }))).status, 403);
        assert.equal((await s.get('/636939444/datos', pase({ ...datos, org: '897463505' }))).status, 403);
        // Otra organización no listada: sigue pública.
        assert.equal((await s.get('/897463505/datos')).status, 200);
        // Ruta sin organización numérica: la decide la ruta, no el middleware.
        assert.equal((await s.get('/auth/yo')).status, 404);
    } finally { s.cerrar(); }
    const t = await servidor({ modo: 'exigir', orgs: '*', exigirOrgs: '*', log: () => {}, pertenencia: async () => true });
    try { assert.equal((await t.get('/897463505/datos')).status, 401); } finally { t.cerrar(); }
});

test('pertenencia: activo, inactivo, inexistente, caché de 10 min y Books caído', async () => {
    _olvidarPertenencias();
    let llamadas = 0;
    const auth = { withToken: f => f('tk') };
    const http = user => ({ async get() { llamadas++; if (user === 404) { const e = new Error('x'); e.response = { status: 404 }; throw e; } if (user === 'caido') throw new Error('red'); return { data: { user } }; } });
    assert.equal(await revisarPertenencia('1', '5', { http: http({ user_id: '5', status: 'active' }), auth, ahora: 0 }), true);
    assert.equal(await revisarPertenencia('1', '5', { http: http({ user_id: '5', status: 'inactive' }), auth, ahora: 60_000 }), true, 'usa la caché');
    assert.equal(llamadas, 1);
    assert.equal(await revisarPertenencia('1', '5', { http: http({ user_id: '5', status: 'inactive' }), auth, ahora: 11 * 60_000 }), false);
    assert.equal(await revisarPertenencia('1', '6', { http: http(404), auth, ahora: 0 }), false);
    assert.equal(await revisarPertenencia('1', '5', { http: http('caido'), auth, ahora: 30 * 60_000 }), false, 'Books caído: último resultado');
    await assert.rejects(revisarPertenencia('1', '7', { http: http('caido'), auth, ahora: 0 }), e => e.status === 503 && e.stage === 'auth');
});

test('PrebillApiClient manda X-Aptus-Usuario-* solo cuando hay usuario', async () => {
    let visto;
    const config = { get: async () => ({ endpoint: 'https://x/api', token: 't' }) };
    const api = new PrebillApiClient('636939444', { config, http: { async request(c) { visto = c; return { data: {} }; } } });
    await api.request('get', '/clientes');
    assert.equal(visto.headers, undefined);
    const s = await (async () => {
        const app = express();
        usarPase(app, { modo: 'observar', orgs: '*', log: () => {} });
        app.get('/:organizationId/x', async (req, res) => { await api.request('post', '/tiempos', { data: {} }); res.json({}); });
        const srv = app.listen(0); await new Promise(r => srv.once('listening', r)); return srv;
    })();
    try {
        await fetch(`http://127.0.0.1:${s.address().port}/636939444/x`, { headers: { 'X-Aptus-Pase': pase() } });
        assert.equal(visto.headers['X-Aptus-Usuario-Id'], '123');
        assert.equal(visto.params.token, 't');
    } finally { s.close(); }
});

test('alcance: por omisión solo Sandbox; las demás organizaciones quedan apagadas', async () => {
    assert.equal(modoDe('636939444', { modo: undefined, orgs: undefined }), 'observar');
    assert.equal(modoDe('897463505', { modo: 'exigir', orgs: undefined }), 'apagado');
    assert.equal(modoDe('897463505', { modo: 'exigir', orgs: '636939444,897463505' }), 'exigir');
    const logs = [];
    const s = await servidor({ modo: 'exigir', exigirOrgs: '*', log: (...a) => logs.push(a), pertenencia: async () => true });
    try {
        assert.equal((await s.get('/897463505/datos')).status, 200, 'Ava Firm sigue pública');
        assert.equal((await s.get('/636939444/datos')).status, 401, 'Sandbox exige');
        assert.equal(logs.length, 0);
    } finally { s.cerrar(); }
});
