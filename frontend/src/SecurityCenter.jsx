import React, { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, Monitor, RefreshCw } from 'lucide-react';

export default function SecurityCenter({ apiFetch, onSession }) {
    const [data, setData] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [passwords, setPasswords] = useState({current: '', next: '', confirm: ''});
    async function load() {
        const response = await apiFetch('/api/security');
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'No se pudo consultar la seguridad.');
        setData(result);
    }
    async function run(action) {
        setBusy(true); setError(''); setMessage('');
        try { await action(); } catch (e) { setError(e.message); }
        finally { setBusy(false); }
    }
    useEffect(() => { run(load); }, []);
    async function revoke() {
        const response = await apiFetch('/api/auth/revoke-others', {
            method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}',
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error);
        await load();
        setMessage(`Se cerraron ${result.revoked} sesiones. Esta sesión sigue activa.`);
    }
    async function changePassword(event) {
        event.preventDefault();
        await run(async () => {
            if (passwords.next !== passwords.confirm) throw Error('Las contraseñas no coinciden.');
            const response = await apiFetch('/api/auth/password', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({current_password: passwords.current, new_password: passwords.next}),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            onSession(result);
            setPasswords({current: '', next: '', confirm: ''});
            await load();
            setMessage('Contraseña actualizada. Las sesiones anteriores quedaron cerradas.');
        });
    }
    return <div className="security-center">
        {error && <p className="security-error" role="alert">{error}</p>}
        {message && <p className="security-notice" role="status">{message}</p>}
        <section className="panel security-panel">
            <div className="security-title"><ShieldCheck size={22}/><h2>Estado de protección</h2>
                <button disabled={busy} onClick={() => run(load)} aria-label="Actualizar seguridad"><RefreshCw size={16}/></button>
            </div>
            {!data ? <p>{busy ? 'Comprobando…' : 'Actualiza para volver a consultar.'}</p> : <>
                <div className="security-grid">
                    <article><small>TRANSPORTE</small><strong>{data.https ? 'HTTPS activo' : 'HTTP · sin cifrado de transporte'}</strong></article>
                    <article><small>ALMACENAMIENTO</small><strong>AES-256-GCM</strong></article>
                    <article><small>SESIONES</small><strong>Caducan en {data.session_hours} horas</strong></article>
                    <article><small>RETENCIÓN</small><strong>{data.retention_days} días de informes</strong></article>
                </div>
                <p>Protección contra intentos repetidos, validación de solicitudes y registro de acciones. {data.demo_mode ? 'Este espacio utiliza SSH simulado.' : 'SSH comprueba la identidad del servidor.'}</p>
                <p>Edición local. Estos controles no equivalen a una auditoría externa de seguridad.</p>
            </>}
        </section>
        <section className="panel security-panel">
            <div className="security-title"><Monitor size={22}/><h2>Tus sesiones</h2></div>
            {data?.sessions.map((session, index) => <div className="session-row" key={`${session.created_at}-${index}`}>
                <div><strong>{session.current ? 'Esta sesión' : 'Otra sesión abierta'}</strong><small>Inicio: {new Date(session.created_at).toLocaleString()}</small></div>
                <span>Vence: {new Date(session.expires_at).toLocaleString()}</span>
            </div>)}
            <button disabled={busy || !data?.sessions.some(s => !s.current)} onClick={() => run(revoke)}>Cerrar las otras sesiones</button>
        </section>
        <section className="panel security-panel">
            <div className="security-title"><KeyRound size={22}/><h2>Cambiar contraseña</h2></div>
            <p>Confirma tu contraseña actual. El cambio cierra todas las sesiones anteriores.</p>
            <form className="password-form" onSubmit={changePassword}>
                {[['current', 'Contraseña actual'], ['next', 'Nueva contraseña'], ['confirm', 'Repite la nueva contraseña']].map(([key, label]) => <label key={key}>{label}
                    <input type="password" required minLength={key === 'current' ? 1 : 12} maxLength={128} autoComplete={key === 'current' ? 'current-password' : 'new-password'} value={passwords[key]} onChange={e => setPasswords({...passwords, [key]: e.target.value})}/>
                </label>)}
                <button disabled={busy} type="submit">{busy ? 'Procesando…' : 'Actualizar contraseña'}</button>
            </form>
        </section>
    </div>;
}
