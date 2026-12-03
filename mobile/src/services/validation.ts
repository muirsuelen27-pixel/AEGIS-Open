import type { Batch, Session } from '../models';

export function normalizeBaseUrl(value: string): string {
    let url: URL;
    try { url = new URL(value.trim()); } catch { throw Error('Introduce una dirección HTTPS válida.'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
        throw Error('Usa solo el origen HTTPS, sin usuario, rutas, parámetros ni fragmentos.');
    }
    return url.origin;
}
export function validateSession(value: unknown): Session {
    const s = value as Session;
    if (!s || typeof s.access_token !== 'string' || s.access_token.length < 20 || typeof s.csrf_token !== 'string' || s.csrf_token.length < 20 || !s.user || typeof s.user.id !== 'number' || typeof s.user.username !== 'string' || !['admin','user'].includes(s.user.role)) {
        throw Error('La respuesta de sesión no es compatible con AEGIS Mobile.');
    }
    return {...s, baseUrl: normalizeBaseUrl(s.baseUrl)};
}
export function validateBatch(value: unknown): Batch {
    const b = value as Batch;
    if (!b || !Array.isArray(b.reviewed) || (b.batch_id !== null && !Number.isInteger(b.batch_id))) throw Error('Informe no válido.');
    if (b.report !== null && (!b.report || !Array.isArray(b.report.events) || !Array.isArray(b.report.alerts) || !Array.isArray(b.report.rejected))) throw Error('El informe no contiene las secciones esperadas.');
    return b;
}
