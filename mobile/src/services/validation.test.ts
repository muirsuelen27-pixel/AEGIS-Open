import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeBaseUrl, validateSession, validateBatch } from './validation.ts';
import { createDemo, demoBatch } from '../demo.ts';

test('connection requires an HTTPS origin without embedded credentials or path', () => {
    assert.equal(normalizeBaseUrl(' https://aegis.example:8443/ '), 'https://aegis.example:8443');
    for (const value of ['http://localhost:8000', 'https://user:pass@aegis.example', 'https://aegis.example/path', 'https://aegis.example?token=abc', 'file:///tmp/test']) assert.throws(() => normalizeBaseUrl(value));
});
test('sessions reject absent credentials and unknown roles', () => {
    assert.throws(() => validateSession({}));
    assert.throws(() => validateSession({baseUrl:'https://aegis.example', access_token:'x'.repeat(32), csrf_token:'y'.repeat(32), user:{id:1,username:'test',role:'owner'}}));
});
test('demo is isolated, has consistent evidence and distinct mutable copies', () => {
    const first = createDemo();
    const second = createDemo();
    first.batch.reviewed.push('changed');
    assert.equal(second.batch.reviewed.includes('changed'), false);
    assert.ok(first.servers.every(server => server.hostname.endsWith('.invalid')));
    for (const id of [9001,9002]) {
        const batch = validateBatch(demoBatch(id));
        const events = new Set(batch.report!.events.map(event => event.event_id));
        assert.ok(batch.report!.source.startsWith('DEMO'));
        assert.ok(batch.report!.alerts.every(alert => alert.event_ids.every(id => events.has(id))));
    }
});
