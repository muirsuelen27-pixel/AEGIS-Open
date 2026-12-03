import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AppState} from 'react-native';
import type {Batch, Session, Workspace} from '../models';
import {createDemo, demoBatch} from '../demo';
import {AegisApi, ApiError} from '../services/api';
import {clearSession, hasSavedSession, readSession, replaceSession, saveSession} from '../services/vault';
import {notificationsPreference, notifyNewAlerts, setNotificationsPreference} from '../services/alertsNotifications';
import {newAlertCount} from '../services/alertPolicy';
import {trainingEnabled} from '../edition';

type Mode = 'welcome' | 'demo' | 'live';
type State = {
  mode: Mode; session: Session | null; workspace: Workspace | null; loading: boolean;
  error: string | null; lastSync: Date | null; savedSession: boolean;
  serverChecks: Record<string,{connected:boolean;message:string;checkedAt:string}>;
  recordServerCheck: (id:string, result:{connected:boolean;message:string}) => void;
  enterDemo: () => void; login: (url: string, name: string, password: string, biometric: boolean) => Promise<void>;
  restore: () => Promise<void>; refresh: () => Promise<void>; leave: () => Promise<void>;
  review: (alertId: string, reviewed: boolean) => Promise<void>;
  openBatch: (id: number) => Promise<void>;
  exportReport: (id: number, format: 'pdf' | 'aegis') => Promise<void>;
  revokeOthers: () => Promise<number>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  importEvents: (events: unknown[], source: string) => Promise<void>;
  notificationsEnabled: boolean; setNotificationsEnabled: (enabled: boolean) => Promise<void>;
};
const Context = createContext<State | null>(null);

async function loadWorkspace(session: Session) {
  const api = new AegisApi(session);
  if (session.demo_mode && !trainingEnabled) {
    try { await api.logout(); } catch { /* Deny entry even if revocation fails. */ }
    throw new ApiError('Esta cuenta pertenece al laboratorio. Usa una cuenta de tu empresa.', 401);
  }
  return api.load();
}

export function AegisProvider({children}: {children: React.ReactNode}) {
  const [mode, setMode] = useState<Mode>('welcome');
  const [session, setSession] = useState<Session | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [savedSession, setSavedSession] = useState(false);
  const [serverChecks,setServerChecks] = useState<State['serverChecks']>({});
  const [notificationsEnabled, setNotificationState] = useState(false);
  const seenBatch = useRef<number | null>(null);
  useEffect(() => {hasSavedSession().then(setSavedSession).catch(() => setSavedSession(false));}, []);
  useEffect(() => {notificationsPreference().then(setNotificationState).catch(() => {});}, []);
  const setNotificationsEnabled = useCallback(async (enabled: boolean) => {
    setNotificationState(await setNotificationsPreference(enabled));
  }, []);

  const enterDemo = useCallback(() => {
    if (!trainingEnabled) return;
    seenBatch.current = null; setSession(null); setWorkspace(createDemo()); setMode('demo'); setError(null); setLastSync(new Date());setServerChecks({});
  }, []);
  const login = useCallback(async (url: string, name: string, password: string, biometric: boolean) => {
    setLoading(true); setError(null);
    try {
      const next = await AegisApi.login(url, name, password);
      const data = await loadWorkspace(next);
      await saveSession(next, biometric);
      seenBatch.current = data.batch.batch_id;
      setSession(next); setWorkspace(data); setMode('live'); setSavedSession(true); setLastSync(new Date());setServerChecks({});
    } catch (e) {setError(message(e)); throw e;} finally {setLoading(false);}
  }, []);
  const restore = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const stored = await readSession();
      if (!stored) throw Error('No hay una sesión guardada o se canceló el desbloqueo.');
      const data = await loadWorkspace(stored);
      seenBatch.current = data.batch.batch_id;
      setSession(stored); setWorkspace(data); setMode('live'); setLastSync(new Date());setServerChecks({});
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {await clearSession(); setSavedSession(false);}
      setError(message(e)); throw e;
    } finally {setLoading(false);}
  }, []);
  const refresh = useCallback(async () => {
    if (mode === 'demo') {setWorkspace(createDemo()); setLastSync(new Date()); return;}
    if (!session) return;
    setLoading(true); setError(null);
    try {
      const data = await new AegisApi(session).load();
      if (notificationsEnabled && !session.demo_mode) {
        const count = newAlertCount(seenBatch.current, data.batch);
        if (count) await notifyNewAlerts(count).catch(() => {});
      }
      seenBatch.current = data.batch.batch_id;
      setWorkspace(data); setLastSync(new Date());
    }
    catch (e) {setError(message(e)); if (e instanceof ApiError && e.status === 401) {setMode('welcome'); setSession(null); setWorkspace(null); await clearSession(); setSavedSession(false);}}
    finally {setLoading(false);}
  }, [mode, session, notificationsEnabled]);
  useEffect(() => {
    if (mode !== 'live' || !session || session.demo_mode || !notificationsEnabled) return;
    const timer = setInterval(() => {if (AppState.currentState === 'active') void refresh();}, 60_000);
    return () => clearInterval(timer);
  }, [mode, session, notificationsEnabled, refresh]);
  const leave = useCallback(async () => {
    if (session) {try {await new AegisApi(session).logout();} catch {/* local logout still clears the token */}}
    seenBatch.current = null; await clearSession(); setSavedSession(false); setSession(null); setWorkspace(null); setMode('welcome'); setError(null); setLastSync(null);setServerChecks({});
  }, [session]);
  const review = useCallback(async (alertId: string, reviewed: boolean) => {
    if (!workspace?.batch.batch_id) return;
    const id = workspace.batch.batch_id;
    if (mode === 'live' && session) await new AegisApi(session).review(id, alertId, reviewed);
    setWorkspace(previous => previous ? {...previous, batch: {...previous.batch,
      reviewed: reviewed ? [...new Set([...previous.batch.reviewed, alertId])] : previous.batch.reviewed.filter(item => item !== alertId),
    }} : previous);
  }, [mode, session, workspace]);
  const openBatch = useCallback(async (id: number) => {
    const batch: Batch = mode === 'demo' ? demoBatch(id) : await new AegisApi(session!).batch(id);
    setWorkspace(previous => previous ? {...previous, batch} : previous);
  }, [mode, session]);
  const exportReport = useCallback(async (id: number, format: 'pdf' | 'aegis') => {
    if (mode !== 'live' || !session) throw Error('La exportación solo está disponible con datos reales.');
    await new AegisApi(session).exportReport(id, format);
  }, [mode, session]);
  const revokeOthers = useCallback(async () => {
    if (!session) return 0;
    const result = await new AegisApi(session).revokeOthers();
    return result.revoked;
  }, [session]);
  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!session) throw Error('Inicia sesión para cambiar la contraseña.');
    const next = await new AegisApi(session).changePassword(currentPassword, newPassword);
    try {await replaceSession(next); setSession(next);}
    catch (error) {
      try {await new AegisApi(next).logout();} catch {/* the device still discards the token */}
      await clearSession(); setSavedSession(false); setSession(null); setWorkspace(null); setMode('welcome'); throw error;
    }
  }, [session]);
  const importEvents = useCallback(async (events: unknown[], source: string) => {
    if (mode !== 'live' || !session) throw Error('Conecta una cuenta real para analizar eventos.');
    const api = new AegisApi(session);
    const batch = await api.analyze(events, source);
    const updated = await api.load();
    seenBatch.current = batch.batch_id;
    if (notificationsEnabled && !session.demo_mode && batch.report?.alerts.length) await notifyNewAlerts(batch.report.alerts.length).catch(() => {});
    setWorkspace({...updated, batch}); setLastSync(new Date());
  }, [mode, session, notificationsEnabled]);
  const recordServerCheck = useCallback((id:string,result:{connected:boolean;message:string})=>{
    setServerChecks(previous=>({...previous,[id]:{...result,checkedAt:new Date().toISOString()}}));
  },[]);
  const value = useMemo(() => ({mode, session, workspace, loading, error, lastSync, savedSession,
    serverChecks,recordServerCheck,enterDemo, login, restore, refresh, leave, review, openBatch, exportReport, revokeOthers, changePassword, importEvents, notificationsEnabled, setNotificationsEnabled}),
    [mode, session, workspace, loading, error, lastSync, savedSession,serverChecks,recordServerCheck, enterDemo, login, restore, refresh, leave, review, openBatch, exportReport, revokeOthers, changePassword, importEvents, notificationsEnabled, setNotificationsEnabled]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAegis() {const value = useContext(Context); if (!value) throw Error('AEGIS provider missing'); return value;}
export function message(error: unknown) {return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';}
