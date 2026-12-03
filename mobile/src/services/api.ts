import { Platform } from 'react-native';
import { fetch } from 'expo/fetch';
import type { Session, Workspace, Batch, SecurityState, ServerRecord, HistoryEntry, AuditEntry, Account } from '../models';
import { normalizeBaseUrl, validateSession, validateBatch } from './validation';

export class ApiError extends Error {
    constructor(message: string, public status = 0) { super(message); }
}

async function request(baseUrl: string, path: string, session?: Session, payload?: unknown): Promise<Response> {
    if (Platform.OS === 'web') throw new ApiError('La vista web permite la demo. Usa la app iOS o Android para conectar tu backend.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
        const response = await fetch(normalizeBaseUrl(baseUrl) + path, {
            method: payload === undefined ? 'GET' : 'POST',
            credentials: 'omit', redirect: 'error', signal: controller.signal,
            headers: {
                'X-Aegis-Client': 'mobile', 'Accept': 'application/json',
                ...(payload === undefined ? {} : {'Content-Type': 'application/json'}),
                ...(session ? {'Authorization': `Bearer ${session.access_token}`, 'X-CSRF-Token': session.csrf_token} : {}),
            },
            body: payload === undefined ? undefined : JSON.stringify(payload),
        });
        if (response.redirected || (response.url && new URL(response.url).origin !== normalizeBaseUrl(baseUrl))) throw new ApiError('El servidor intentó redirigir la conexión.');
        if (!response.ok) {
            let message = response.status === 401 ? 'La sesión terminó. Inicia sesión de nuevo.' : 'No se pudo completar la solicitud.';
            try { const detail = await response.json(); if (typeof detail.error === 'string') message = detail.error; } catch {}
            throw new ApiError(message, response.status);
        }
        return response;
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError('No se pudo conectar de forma segura. Comprueba la red, el certificado y la dirección del backend.');
    } finally { clearTimeout(timeout); }
}

export class AegisApi {
    constructor(private session: Session) { validateSession(session); }
    static async login(baseUrl: string, username: string, password: string): Promise<Session> {
        const origin = normalizeBaseUrl(baseUrl);
        const result = await (await request(origin, '/api/mobile/login', undefined, {username, password})).json();
        return validateSession({...result, baseUrl: origin});
    }
    private async json(path: string, payload?: unknown): Promise<any> {
        return (await request(this.session.baseUrl, path, this.session, payload)).json();
    }
    async load(): Promise<Workspace> {
        const [batch, history, servers, audit] = await Promise.all([
            this.json('/api/state'), this.json('/api/history'), this.json('/api/servers?include_archived=1'),
            this.session.user.role === 'admin' ? this.json('/api/audit') : Promise.resolve({entries: []}),
        ]);
        if (!Array.isArray(history.batches) || !Array.isArray(servers.servers) || !Array.isArray(audit.entries)) throw new ApiError('Datos del espacio de trabajo no válidos.');
        return {batch: validateBatch(batch), history: history.batches as HistoryEntry[], servers: servers.servers as ServerRecord[], audit: audit.entries as AuditEntry[]};
    }
    async batch(id: number): Promise<Batch> { return validateBatch(await this.json(`/api/history/${id}`)); }
    async review(batchId: number, alertId: string, reviewed: boolean): Promise<void> { await this.json('/api/review', {batch_id: batchId, alert_id: alertId, reviewed}); }
    async probe(serverId: string): Promise<{connected:boolean;message:string}> { return this.json(`/api/servers/${encodeURIComponent(serverId)}/test`, {since_hours: 1}); }
    async collect(serverId: string): Promise<Batch> { return validateBatch(await this.json(`/api/servers/${encodeURIComponent(serverId)}/collect`, {since_hours: 1})); }
    async logout(): Promise<void> { await this.json('/api/auth/logout', {}); }
    async security(): Promise<SecurityState> { return this.json('/api/security'); }
    async users(): Promise<Account[]> {
        const result = await this.json('/api/users');
        if (!Array.isArray(result.users)) throw new ApiError('La lista de usuarios no es válida.');
        return result.users;
    }
    async createUser(username: string, password: string, role: Account['role']): Promise<Account> {
        const result = await this.json('/api/users', {username, password, role});
        if (!result.user?.username) throw new ApiError('La cuenta no se pudo verificar.');
        return result.user;
    }
    async analyze(events: unknown[], source: string): Promise<Batch> {
        return validateBatch(await this.json('/api/analyze', {events, source}));
    }
    async revokeOthers(): Promise<{revoked:number}> { return this.json('/api/auth/revoke-others', {}); }
    async changePassword(currentPassword: string, newPassword: string): Promise<Session> {
        const result = await this.json('/api/auth/password', {current_password: currentPassword, new_password: newPassword});
        return validateSession({...result, baseUrl: this.session.baseUrl});
    }
    async createServer(server: {id:string;hostname:string;port:number;username:string}): Promise<void> {
        await this.json('/api/servers', server);
    }
    async updateServer(id: string, server: {hostname:string;port:number;username:string}): Promise<void> {
        await this.json(`/api/servers/${encodeURIComponent(id)}/update`, server);
    }
    async setServerArchived(id: string, archived: boolean): Promise<void> {
        await this.json(`/api/servers/${encodeURIComponent(id)}/${archived?'archive':'restore'}`, {});
    }
    async exportReport(batchId: number, format: 'pdf' | 'aegis'): Promise<void> {
        const {File, Paths} = await import('expo-file-system');
        const Sharing = await import('expo-sharing');
        if (!await Sharing.isAvailableAsync()) throw new ApiError('El sistema no permite compartir archivos en este dispositivo.');
        const response = await request(this.session.baseUrl, `/api/${format === 'pdf' ? 'pdf' : 'export'}/${batchId}`, this.session);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const file = new File(Paths.cache, `aegis-${batchId}-${Date.now()}.${format}`);
        try {
            file.create(); file.write(bytes);
            await Sharing.shareAsync(file.uri, {mimeType: format === 'pdf' ? 'application/pdf' : 'application/octet-stream', dialogTitle: 'Compartir informe AEGIS'});
        } finally { if (file.exists) file.delete(); }
    }
}
