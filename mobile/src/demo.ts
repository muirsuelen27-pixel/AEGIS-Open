import type { AlertRecord, Batch, EventRecord, Workspace } from './models';

const timestamp = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString();

/** Offline fixtures only. No API, storage, remote action or real identity is used. */
export function createDemo(): Workspace {
    const events: EventRecord[] = Array.from({length: 48}, (_, index) => ({
        event_id: `DEMO-EVENT-${index + 1}`,
        timestamp: timestamp(60 - index), source: 'DEMO · Simulación local',
        category: index % 7 === 0 ? 'system' : 'authentication',
        host: ['demo-edge-01', 'demo-api-02', 'demo-db-03'][index % 3],
        schema_version: 1,
        payload: {action: index % 7 === 0 ? 'service_started' : index % 5 === 0 ? 'login_success' : 'login_failed', username: 'demo-operator', remote_address: `192.0.2.${index % 10 + 1}`, simulated: true},
    }));
    const definitions = [
        ['critical', 'Escenario ficticio de prioridad crítica. Repetición intensiva de fallos de acceso; la prioridad pertenece a esta demo, no a una regla del motor real.'],
        ['high', 'Escenario ficticio de prioridad alta. Acceso exitoso después de fallos; revisar usuario y origen.'],
        ['warning', 'Escenario ficticio de advertencia. Varios intentos fallidos en una ventana corta.'],
        ['info', 'Escenario ficticio informativo. Actividad de autenticación para practicar la revisión.'],
    ];
    const alerts: AlertRecord[] = definitions.map(([severity, reason], index) => {
        const evidence = events.filter(e => e.host === ['demo-edge-01','demo-api-02','demo-db-03'][index % 3]).slice(index, index + 3);
        return {alert_id: `DEMO-ALERT-${index + 1}`, event_id: evidence.at(-1)!.event_id,
            event_ids: evidence.map(e => e.event_id), host: evidence[0].host, count: 3,
            threshold: 3, window_minutes: 5, rule_id: `DEMO-SCENARIO-${index + 1}`, severity, reason};
    });
    const batch: Batch = {batch_id: 9001, reviewed: ['DEMO-ALERT-4'], report: {
        source: 'DEMO · Datos ficticios / turno de revisión', processed_at: timestamp(1),
        received: events.length, events, alerts, rejected: [],
    }};
    return {batch,
        history: [
            {batch_id: 9001, source: batch.report!.source, processed_at: batch.report!.processed_at, received: 48, alerts: 4, rejected: 0},
            {batch_id: 9002, source: 'DEMO · Revisión anterior', processed_at: timestamp(240), received: 16, alerts: 1, rejected: 0},
        ],
        servers: ['demo-edge-01','demo-api-02','demo-db-03'].map((id, index) => ({
            id, hostname: `${id}.invalid`, username: 'demo-reader', port: 22,
            connected: index !== 2, checked_at: timestamp(index + 1), event_count: 16,
        })),
        audit: [
            {username: 'demo-admin', action: 'DEMO auth.login', resource: 'Sesión simulada', created_at: timestamp(45)},
            {username: 'demo-admin', action: 'DEMO server.test', resource: 'demo-edge-01', created_at: timestamp(30)},
            {username: 'demo-analyst', action: 'DEMO alert.review', resource: 'DEMO-ALERT-4', created_at: timestamp(12)},
            {username: 'demo-admin', action: 'DEMO server.update', resource: 'demo-api-02', created_at: timestamp(8)},
            {username: 'demo-analyst', action: 'DEMO auth.logout', resource: 'Sesión simulada', created_at: timestamp(3)},
        ],
    };
}

export function demoBatch(id: number): Batch {
    const batch = createDemo().batch;
    if (id === 9001) return batch;
    if (id !== 9002) throw Error('Informe de demostración no encontrado.');
    return {...batch, batch_id: 9002, reviewed: [], report: {...batch.report!,
        source: 'DEMO · Revisión anterior', processed_at: timestamp(240), received: 16,
        events: batch.report!.events.filter(e => e.host === 'demo-edge-01'),
        alerts: batch.report!.alerts.filter(a => a.alert_id === 'DEMO-ALERT-1'),
    }};
}
