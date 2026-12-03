export interface User { id: number; username: string; role: 'admin' | 'user' }
export interface Account { id: number; username: string; role: 'admin' | 'user'; created_at?: string }
export interface EventRecord { event_id: string; timestamp: string; source: string; category: string; host: string; payload: Record<string, unknown>; schema_version: number }
export interface AlertRecord { alert_id: string; event_id: string; event_ids: string[]; host: string; count: number; threshold: number; window_minutes: number; rule_id: string; severity: string; reason: string; confidence?: number }
export interface Report { source: string; processed_at: string; received: number; events: EventRecord[]; alerts: AlertRecord[]; rejected: {index:number;reason:string}[] }
export interface Batch { batch_id: number | null; report: Report | null; reviewed: string[] }
export interface HistoryEntry { batch_id: number; source: string; processed_at: string; received: number; alerts: number; rejected: number }
export interface ServerRecord { id: string; hostname: string; port: number; username: string; archived?: boolean; connected?: boolean; checked_at?: string; event_count?: number }
export interface AuditEntry { username: string | null; action: string; resource: string; created_at: string }
export interface Workspace { batch: Batch; history: HistoryEntry[]; servers: ServerRecord[]; audit: AuditEntry[] }
export interface Session { baseUrl: string; access_token: string; csrf_token: string; user: User; demo_mode?: boolean }
export interface SecurityState { https: boolean; retention_days: number; session_hours: number; demo_mode: boolean; sessions: {created_at:string;expires_at:string;current:boolean}[] }
