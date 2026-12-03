import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
    Shield,
    Activity,
    Bell,
    FileJson,
    ArrowUpRight,
    Upload,
    FileText,
    Search,
    X,
    Check,
    Download,
    Server,
    CircleDot,
    RotateCcw,
} from "lucide-react";
import "./style.css";
import SecurityCenter from "./SecurityCenter";

const blank = { events: [], alerts: [], rejected: [], received: 0 };
function App() {
    const [report, setReport] = useState(blank),
        [tab, setTab] = useState("Actividad");
    const [query, setQuery] = useState(""),
        [filter, setFilter] = useState("Todos");
    const [selected, setSelected] = useState(null),
        [busy, setBusy] = useState(false);
    const [error, setError] = useState(""),
        [online, setOnline] = useState(false);
    const [reviewed, setReviewed] = useState(new Set()),
        [notice, setNotice] = useState("");
    const [alertFilter, setAlertFilter] = useState("Todas"),
        [alertQuery, setAlertQuery] = useState("");
    const [batchId, setBatchId] = useState(null),
        [history, setHistory] = useState([]);
    const [servers, setServers] = useState([]),
        [serverForm, setServerForm] = useState({
            id: "",
            hostname: "",
            port: "22",
            username: "",
            key_file: "",
        });
    const [serverPassphrase, setServerPassphrase] = useState("");
    const [editingServer, setEditingServer] = useState(null);
    const [serverQuery, setServerQuery] = useState("");
    const [showArchived, setShowArchived] = useState(false);
    const [serverChecks, setServerChecks] = useState({});
    const [serverAction, setServerAction] = useState(null);
    const [sinceHours, setSinceHours] = useState("1");
    const [auth, setAuth] = useState({
        checked: false,
        setupRequired: false,
        user: null,
        csrfToken: "",
    });
    const [authForm, setAuthForm] = useState({
        username: "",
        password: "",
        passwordConfirm: "",
    });
    const [accountForm, setAccountForm] = useState({
        username: "",
        password: "",
        role: "user",
    });
    const [users, setUsers] = useState([]);
    const [audit, setAudit] = useState([]);
    const [allowRegistration, setAllowRegistration] = useState(false);
    const registrationPage = allowRegistration && window.location.pathname === "/register";
    const creatingAccount = auth.setupRequired || registrationPage;
    const input = useRef(),
        close = useRef();
    async function apiFetch(url, options = {}) {
        const headers = new Headers(options.headers || {});
        if (options.method && options.method !== "GET" && auth.csrfToken)
            headers.set("X-CSRF-Token", auth.csrfToken);
        const response = await fetch(url, { ...options, headers });
        if (response.status === 401) {
            setAuth(previous => ({...previous, user: null, csrfToken: ''}));
            setReport(blank); setHistory([]); setServers([]); setSelected(null);
            setReviewed(new Set()); setBatchId(null); setUsers([]); setAudit([]);
            setError('La sesión terminó. Inicia sesión para continuar.');
        }
        return response;
    }
    async function restoreWorkspace(currentUser = auth.user) {
        try {
            const requests = [
                apiFetch("/api/state"),
                apiFetch("/api/history"),
                apiFetch("/api/servers?include_archived=1"),
            ];
            if (currentUser?.role === "admin") {
                requests.push(apiFetch("/api/users"), apiFetch("/api/audit"));
            }
            const responses = await Promise.all(requests);
            if (responses.some((response) => !response.ok))
                throw Error("No se pudo cargar el espacio de trabajo.");
            const [stateResponse, historyResponse, serversResponse] = responses;
            const state = await stateResponse.json();
            setHistory((await historyResponse.json()).batches);
            setServers((await serversResponse.json()).servers);
            if (currentUser?.role === "admin") {
                setUsers((await responses[3].json()).users);
                setAudit((await responses[4].json()).entries);
            }
            if (state.report) {
                setBatchId(state.batch_id);
                setReport(state.report);
                setReviewed(new Set(state.reviewed));
            } else {
                setBatchId(null);
                setReport(blank);
                setReviewed(new Set());
            }
            setOnline(true);
        } catch (e) {
            setOnline(false);
            setError(e.message || "No se pudo cargar el espacio de trabajo.");
        }
    }
    useEffect(() => {
        async function restore() {
            try {
                const health = await fetch("/api/health");
                if (!health.ok) throw Error("El servidor local no está disponible.");
                setOnline(true);
                const response = await fetch("/api/auth/status");
                if (!response.ok) throw Error("No se pudo comprobar la sesión.");
                const status = await response.json();
                setAllowRegistration(status.allow_registration !== false);
                setAuth({
                    checked: true,
                    setupRequired: status.setup_required,
                    user: status.user,
                    csrfToken: status.csrf_token || "",
                    demoMode: Boolean(status.demo_mode),
                });
                if (status.user) await restoreWorkspace(status.user);
            } catch (e) {
                setOnline(false);
                setAuth((previous) => ({ ...previous, checked: true }));
                setError(e.message || "No se pudo conectar con Python.");
            }
        }
        restore();
    }, []);
    async function submitAuth(e) {
        e.preventDefault();
        if (creatingAccount && authForm.password !== authForm.passwordConfirm) {
            setError("Las contraseñas no coinciden.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            const response = await fetch(
                auth.setupRequired
                    ? "/api/auth/setup"
                    : registrationPage
                      ? "/api/auth/register"
                      : "/api/auth/login",
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        username: authForm.username,
                        password: authForm.password,
                    }),
                },
            );
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setNotice("");
            const nextAuth = {
                checked: true,
                setupRequired: false,
                user: result.user,
                csrfToken: result.csrf_token,
                demoMode: Boolean(result.demo_mode),
            };
            setAuth(nextAuth);
            window.history.replaceState(null, "", "/");
            setTab("Actividad");
            setAuthForm({
                username: "",
                password: "",
                passwordConfirm: "",
            });
            await restoreWorkspace(result.user);
        } catch (e) {
            setError(e.message || "No se pudo iniciar sesión.");
        } finally {
            setBusy(false);
        }
    }
    async function logout() {
        try {
            const response = await apiFetch("/api/auth/logout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}",
            });
            if (!response.ok) throw Error("No se pudo cerrar la sesión.");
            setAuth({
                checked: true,
                setupRequired: false,
                user: null,
                csrfToken: "",
            });
            setTab("Actividad");
            setNotice("");
            setReport(blank);
            setBatchId(null);
            setHistory([]);
            setServers([]);
            setUsers([]);
            setAudit([]);
            setReviewed(new Set());
            setSelected(null);
            setServerChecks({});
            setServerAction(null);
            setEditingServer(null);
            setServerQuery("");
            setShowArchived(false);
            setServerPassphrase("");
            setServerForm({id: "", hostname: "", port: "22", username: "", key_file: ""});
            setError("");
        } catch (e) {
            setError(e.message || "No se pudo cerrar la sesión.");
        }
    }
    useEffect(() => {
        if (!selected) return;
        close.current?.focus();
        const escape = (e) => {
            if (e.key === "Escape") setSelected(null);
        };
        window.addEventListener("keydown", escape);
        return () => window.removeEventListener("keydown", escape);
    }, [selected]);
    async function analyze(events, source) {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await apiFetch("/api/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ events, source }),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setReport(result.report);
            setBatchId(result.batch_id);
            setReviewed(new Set(result.reviewed));
            const historyResponse = await apiFetch("/api/history");
            if (!historyResponse.ok) throw Error("No se pudo actualizar el historial.");
            setHistory((await historyResponse.json()).batches);
            setOnline(true);
            setNotice("Análisis completado");
        } catch (e) {
            setError(e.message || "No se pudo conectar con Python.");
        } finally {
            setBusy(false);
        }
    }
    async function selectBatch(id) {
        if (!id) return;
        setBusy(true);
        try {
            const response = await apiFetch(`/api/history/${id}`);
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setBatchId(result.batch_id);
            setReport(result.report);
            setReviewed(new Set(result.reviewed));
            setError("");
            setNotice("Lote recuperado del historial");
        } catch (e) {
            setError(e.message || "No se pudo cargar el lote.");
        } finally {
            setBusy(false);
        }
    }
    async function updateReview(alertId, value) {
        setBusy(true);
        try {
            const response = await apiFetch("/api/review", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    batch_id: batchId,
                    alert_id: alertId,
                    reviewed: value,
                }),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setReviewed((old) => {
                const next = new Set(old);
                value ? next.add(alertId) : next.delete(alertId);
                return next;
            });
            setError("");
            setNotice(value ? "Alerta marcada como revisada" : "Alerta reabierta");
        } catch (e) {
            setError(e.message || "No se pudo guardar la revisión.");
        } finally {
            setBusy(false);
        }
    }
    async function upload(e) {
        const file = e.target.files[0];
        if (!file) return;
        try {
            if (file.size > 2 * 1024 * 1024)
                throw Error("El límite por archivo es 2 MB.");
            await analyze(JSON.parse(await file.text()), file.name);
        } catch (err) {
            setError("JSON inválido: " + err.message);
        }
        e.target.value = "";
    }
    async function download() {
        setBusy(true);
        try {
            const response = await apiFetch(`/api/export/${batchId}`);
            if (!response.ok) {
                const result = await response.json();
                throw Error(result.error);
            }
            const url = URL.createObjectURL(await response.blob()),
                a = document.createElement("a");
            a.href = url;
            a.download = `aegis-report-${batchId}.aegis`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setError("");
            setNotice("Informe cifrado descargado. Usa la utilidad de descifrado de AEGIS para abrirlo.");
        } catch (e) {
            setError(e.message || "No se pudo cifrar el informe.");
        } finally {
            setBusy(false);
        }
    }
    async function downloadPdf() {
        setBusy(true);
        try {
            const response = await apiFetch(`/api/pdf/${batchId}`);
            if (!response.ok) {
                const result = await response.json();
                throw Error(result.error);
            }
            const url = URL.createObjectURL(await response.blob()),
                a = document.createElement("a");
            a.href = url;
            a.download = `aegis-report-${batchId}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setError("");
            setNotice("PDF descargado. Es legible sin descifrado; guárdalo de forma segura.");
        } catch (e) {
            setError(e.message || "No se pudo generar el PDF.");
        } finally {
            setBusy(false);
        }
    }
    async function refreshServers() {
        setBusy(true);
        try {
            const response = await apiFetch("/api/servers?include_archived=1");
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setServers(result.servers);
            setError("");
            setNotice("Lista de servidores actualizada");
        } catch (e) {
            setError(e.message || "No se pudo actualizar la lista.");
        } finally { setBusy(false); }
    }
    async function archiveServer(server) {
        setBusy(true);
        try {
            const response = await apiFetch(`/api/servers/${encodeURIComponent(server.id)}/${server.archived ? "restore" : "archive"}`, {
                method: "POST", headers: {"Content-Type": "application/json"}, body: "{}",
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setServers(old => old.map(item => item.id === server.id ? {...item, archived: result.archived} : item));
            if (editingServer === server.id) {
                setEditingServer(null);
                setServerForm({id: "", hostname: "", port: "22", username: "", key_file: ""});
            }
            setError("");
            setNotice(result.archived ? "Servidor archivado. Puedes recuperarlo en Ver archivados; su historial se conserva." : "Servidor restaurado");
        } catch (e) { setError(e.message || "No se pudo cambiar el estado del servidor."); }
        finally { setBusy(false); }
    }
    async function addServer(e) {
        e.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const response = await apiFetch(editingServer
                ? `/api/servers/${encodeURIComponent(editingServer)}/update`
                : "/api/servers", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...serverForm,
                    port: Number(serverForm.port),
                }),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setServers((old) => editingServer
                ? old.map((item) => item.id === editingServer ? {...item, ...result.server} : item)
                : [...old, result.server]);
            setEditingServer(null);
            setServerForm({
                id: "",
                hostname: "",
                port: "22",
                username: "",
                key_file: "",
            });
            setError("");
            setNotice(editingServer ? "Servidor actualizado" : "Servidor agregado");
        } catch (e) {
            setError(e.message || "No se pudo agregar el servidor.");
        } finally {
            setBusy(false);
        }
    }
    async function collectServer(server, testOnly = false) {
        setBusy(true);
        setServerAction({id: server.id, testOnly});
        setError("");
        setNotice("");
        try {
            const response = await apiFetch(
                `/api/servers/${encodeURIComponent(server.id)}/${testOnly ? "test" : "collect"}`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        since_hours: Number(sinceHours),
                        passphrase: serverPassphrase || undefined,
                    }),
                },
            );
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setServerChecks(old => ({...old, [server.id]: {ok: true, time: new Date().toLocaleTimeString(), text: auth.demoMode ? "Conexión simulada" : "Conexión verificada"}}));
            if (testOnly) {
                setNotice(`${server.id}: ${result.message} Ya puedes consultar eventos.`);
                return;
            }
            setBatchId(result.batch_id);
            setReport(result.report);
            setReviewed(new Set(result.reviewed));
            const historyResponse = await apiFetch("/api/history");
            if (!historyResponse.ok)
                throw Error("Se recolectó, pero no se pudo actualizar el historial.");
            setHistory((await historyResponse.json()).batches);
            setTab("Actividad");
            setNotice(`Recolección completada: ${server.id}`);
        } catch (e) {
            setError(e.message || "No se pudieron leer los eventos por SSH.");
            setServerChecks(old => ({...old, [server.id]: {ok: false, time: new Date().toLocaleTimeString(), text: e.message || "Conexión fallida"}}));
        } finally {
            setServerAction(null);
            setServerPassphrase("");
            setBusy(false);
        }
    }
    async function addAccount(e) {
        e.preventDefault();
        setBusy(true);
        try {
            const response = await apiFetch("/api/users", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(accountForm),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error);
            setUsers((current) => [...current, {
                ...result.user,
                created_at: new Date().toISOString(),
                created_by: auth.user.username,
            }]);
            setAccountForm({ username: "", password: "", role: "user" });
            setNotice("Cuenta creada");
            setError("");
            const auditResponse = await apiFetch("/api/audit");
            if (auditResponse.ok)
                setAudit((await auditResponse.json()).entries);
        } catch (e) {
            setError(e.message || "No se pudo crear la cuenta.");
        } finally {
            setBusy(false);
        }
    }
    const alertIds = new Set(
        report.alerts.flatMap((a) => a.event_ids || [a.event_id]),
    );
    const pendingAlertCount = report.alerts.filter(
        (alert) => !reviewed.has(alert.alert_id),
    ).length;
    const visibleAlerts = report.alerts.filter((alert) => {
        const isReviewed = reviewed.has(alert.alert_id);
        const matchesFilter = alertFilter === "Todas" ||
            (alertFilter === "Pendientes" ? !isReviewed : isReviewed);
        return matchesFilter && JSON.stringify(alert).toLowerCase().includes(alertQuery.toLowerCase());
    });
    const visible = report.events.filter(
        (e) =>
            (filter === "Todos" ||
                (filter === "Con alerta"
                    ? alertIds.has(e.event_id)
                    : !alertIds.has(e.event_id))) &&
            JSON.stringify(e).toLowerCase().includes(query.toLowerCase()),
    );
    const hosts = new Set(report.events.map((e) => e.host)).size;
    if (!auth.checked) {
        return (
            <div className="auth-screen">
                <section className="auth-card">
                    <img src="/aegis-mark.svg" width="48" height="48" alt="AEGIS" />
                    <h1>Conectando con AEGIS</h1>
                    <p>Comprobando el motor y la sesión local.</p>
                </section>
            </div>
        );
    }
    if (!auth.user) {
        return (
            <div className="auth-screen">
                <form className="auth-card" onSubmit={submitAuth}>
                    <img src="/aegis-mark.svg" width="48" height="48" alt="AEGIS" />
                    <div className="eyebrow">AEGIS · LABORATORIO LOCAL</div>
                    <h1>
                        {auth.setupRequired
                            ? "Crea la cuenta administradora."
                            : registrationPage
                              ? "Crea tu cuenta de analista."
                              : "Bienvenido de nuevo."}
                    </h1>
                    <p>
                        {auth.setupRequired
                            ? "Esta cuenta inicial administrará el espacio compartido."
                            : registrationPage
                              ? "Regístrate para consultar y revisar el laboratorio compartido."
                              : "Inicia sesión para acceder a las fuentes y al historial del laboratorio."}
                    </p>
                    <label>
                        Usuario
                        <input
                            autoComplete="username"
                            required
                            minLength={3}
                            maxLength={32}
                            pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}"
                            title="De 3 a 32 caracteres: letras sin tildes, números, punto, guion o guion bajo. Empieza con una letra o un número."
                            value={authForm.username}
                            onChange={(e) =>
                                setAuthForm({
                                    ...authForm,
                                    username: e.target.value,
                                })
                            }
                        />
                        {creatingAccount && (
                            <small>De 3 a 32 caracteres, sin espacios ni tildes.</small>
                        )}
                    </label>
                    <label>
                        Contraseña
                        <input
                            type="password"
                            autoComplete={
                                creatingAccount
                                    ? "new-password"
                                    : "current-password"
                            }
                            required
                            minLength={12}
                            maxLength={128}
                            value={authForm.password}
                            onChange={(e) =>
                                setAuthForm({
                                    ...authForm,
                                    password: e.target.value,
                                })
                            }
                        />
                        {creatingAccount && (
                            <small>Usa al menos 12 caracteres.</small>
                        )}
                    </label>
                    {creatingAccount && (
                        <label>
                            Confirma tu contraseña
                            <input
                                type="password"
                                autoComplete="new-password"
                                required
                                minLength={12}
                                maxLength={128}
                                value={authForm.passwordConfirm}
                                onChange={(e) =>
                                    setAuthForm({
                                        ...authForm,
                                        passwordConfirm: e.target.value,
                                    })
                                }
                            />
                        </label>
                    )}
                    {error && <span role="alert" className="error">{error}</span>}
                    <button className="primary auth-submit" disabled={busy}>
                        {busy
                            ? "Un momento…"
                            : auth.setupRequired
                              ? "Crear cuenta y entrar"
                              : registrationPage
                                ? "Registrarme como analista"
                                : "Iniciar sesión"}
                    </button>
                    {!auth.setupRequired && allowRegistration && (
                        <p className="auth-switch">
                            {registrationPage
                                ? "¿Ya tienes cuenta?"
                                : "¿No tienes cuenta?"}{" "}
                            <a href={registrationPage ? "/" : "/register"}>
                                {registrationPage
                                    ? "Inicia sesión"
                                    : "Regístrate"}
                            </a>
                        </p>
                    )}
                    {auth.setupRequired && registrationPage && (
                        <p className="auth-switch">
                            Primero hay que crear la cuenta administradora
                            inicial.
                        </p>
                    )}
                </form>
            </div>
        );
    }
    return (
        <div className="shell">
            <aside>
                <a className="brand" href="/" aria-label="AEGIS inicio">
                    <img src="/aegis-mark.svg" width="40" height="40" alt="" />
                    <span>
                        AEGIS<small>SENTINEL WORKSPACE</small>
                    </span>
                </a>
                <div className="workspace">
                    <span className="avatar">
                        {auth.user.username.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                        {auth.user.username}
                        <small>
                            {auth.user.role === "admin"
                                ? "Administración"
                                : "Analista"}
                        </small>
                    </div>
                    <span className="dot" />
                </div>
                <p className="label">WORKSPACE</p>
                <nav>
                    {[
                        [Activity, "Actividad"],
                        [Bell, "Alertas"],
                        [FileJson, "Contrato"],
                        [Server, "Servidores"],
                        [Shield, "Seguridad"],
                        ...(auth.user.role === "admin"
                            ? [[Shield, "Cuentas"]]
                            : []),
                    ].map(([Icon, name]) => (
                        <button
                            className={tab === name ? "active" : ""}
                            key={name}
                            onClick={() => setTab(name)}
                        >
                            <Icon size={18} />
                            {name}
                            {name === "Alertas" && (
                                <span className="badge">
                                    {pendingAlertCount}
                                </span>
                            )}
                        </button>
                    ))}
                </nav>
                <div className="side-bottom">
                    <Shield size={20} />
                    <p>
                        Control humano
                        <small>
                            Cada alerta es una señal para revisar. No se
                            ejecutan respuestas automáticas.
                        </small>
                    </p>
                </div>
                <div className="version">AEGIS / LOCAL 1.0 RC1</div>
            </aside>
            <main>
                <header>
                    <span>
                        Workspace <span className="slash">/</span> {tab}
                    </span>
                    <span className="connection">
                        <i className={online ? "dot" : "dot off"} />
                        {online
                            ? "Motor Python conectado"
                            : "Motor desconectado"}
                    </span>
                    <div className="account-actions">
                        <span>{auth.user.username}</span>
                        <button onClick={logout} disabled={busy}>Cerrar sesión</button>
                    </div>
                </header>
                <section className="page">
                    {auth.demoMode && <div className="panel" role="status" style={{padding: "16px", marginBottom: "20px"}}>
                        <strong>Laboratorio DEMO privado · SSH simulado</strong>
                        <p>Datos ficticios exclusivos de tu cuenta. No se conecta a servidores reales.
                        En Servidores, prueba demo-ubuntu y consulta sus eventos; demo-offline simula un fallo.</p>
                    </div>}
                    <div className="heading">
                        <div>
                            <div className="eyebrow">OBSERVABILIDAD LOCAL</div>
                            <h1>
                                {tab === "Actividad"
                                    ? "Una vista clara de tu entorno."
                                    : tab === "Alertas"
                                      ? "Señales que merecen atención."
                                      : tab === "Contrato"
                                            ? "Un lenguaje común para tus eventos."
                                            : tab === "Servidores"
                                              ? "Agrega fuentes Linux de solo lectura."
                                              : tab === "Seguridad" ? "Tu seguridad, bajo control." : "Cuentas y actividad del laboratorio."}
                            </h1>
                            <p>
                                Recopila, valida y comprende. Tú decides el
                                siguiente paso.
                            </p>
                        </div>
                    </div>
                    {tab !== "Seguridad" && <div className="toolbar">
                        <div className="actions">
                            <button
                                disabled={busy}
                                onClick={() => input.current.click()}
                            >
                                <Upload size={16} />
                                Importar JSON
                            </button>
                            <input
                                ref={input}
                                type="file"
                                accept=".json,application/json"
                                hidden
                                onChange={upload}
                            />
                            {history.length > 0 && (
                                <select
                                    aria-label="Historial de análisis"
                                    disabled={busy}
                                    value={batchId || ""}
                                    onChange={(e) => selectBatch(e.target.value)}
                                >
                                    {history.map((item) => (
                                        <option
                                            key={item.batch_id}
                                            value={item.batch_id}
                                        >
                                            {new Date(
                                                item.processed_at,
                                            ).toLocaleString()}{" "}
                                            · {item.source} · {item.alerts} alertas
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <button
                            disabled={!batchId || busy}
                            title="Genera un PDF legible para imprimir o compartir; contiene datos del informe."
                            onClick={downloadPdf}
                        >
                            <FileText size={16} />
                            Descargar PDF
                        </button>
                        <button
                            disabled={!batchId || busy}
                            title="Descarga una copia cifrada que requiere la clave local de AEGIS."
                            onClick={download}
                        >
                            <Download size={16} />
                            Descargar informe cifrado
                        </button>
                    </div>}
                    <div aria-live="polite" className="feedback">
                        {error ? (
                            <span role="alert" className="error">
                                {error}
                            </span>
                        ) : (
                            notice && (
                                <span>
                                    <Check size={14} /> {notice}
                                </span>
                            )
                        )}
                    </div>
                    {tab !== "Seguridad" && <div className="stats">
                        {[
                            [
                                Activity,
                                "Eventos procesados",
                                report.received,
                                "Registros del lote seleccionado",
                            ],
                            [
                                Server,
                                "Hosts observados",
                                hosts,
                                "Solo los datos importados",
                            ],
                            [
                                Bell,
                                "Señales para revisar",
                                report.alerts.length,
                                "Reglas AEGIS-AUTH-001 y 002",
                            ],
                            [
                                CircleDot,
                                "Registros rechazados",
                                report.rejected.length,
                                "Validación del contrato",
                            ],
                        ].map(([Icon, label, value, sub]) => (
                            <article key={label}>
                                <div>
                                    {label}
                                    <Icon size={17} />
                                </div>
                                <strong>
                                    {value.toString().padStart(2, "0")}
                                </strong>
                                <small>{sub}</small>
                            </article>
                        ))}
                    </div>
                    }
                    {tab === "Actividad" && (
                        <>
                            <div className="pipeline">
                                <span>
                                    <span className="step">01</span>Entrada JSON
                                </span>
                                <span>→</span>
                                <span>
                                    <span className="step">02</span>Validación
                                    Python
                                </span>
                                <span>→</span>
                                <span>
                                    <span className="step">03</span>Detección
                                    explicable
                                </span>
                                <span className="pill">Solo lectura</span>
                            </div>
                            <section className="panel">
                                <div className="panel-top">
                                    <div>
                                        <h2>Actividad de eventos</h2>
                                        <p>
                                            {report.source ||
                                                "Listo para recibir tu primer lote"}
                                        </p>
                                    </div>
                                    <div className="filters">
                                        <label className="search">
                                            <Search size={16} />
                                            <input
                                                aria-label="Buscar eventos"
                                                placeholder="Buscar host, ID, acción…"
                                                value={query}
                                                onChange={(e) =>
                                                    setQuery(e.target.value)
                                                }
                                            />
                                        </label>
                                        <select
                                            aria-label="Filtrar eventos"
                                            value={filter}
                                            onChange={(e) =>
                                                setFilter(e.target.value)
                                            }
                                        >
                                            {[
                                                "Todos",
                                                "Con alerta",
                                                "Sin alerta",
                                            ].map((x) => (
                                                <option key={x}>{x}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="table-wrap">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>EVENTO</th>
                                                <th>HOST / FUENTE</th>
                                                <th>ACCIÓN</th>
                                                <th>HORA LOCAL</th>
                                                <th>ESTADO</th>
                                                <th />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visible.map((e, i) => (
                                                <tr key={i}>
                                                    <td>
                                                        <button
                                                            className="link"
                                                            onClick={() =>
                                                                setSelected(e)
                                                            }
                                                        >
                                                            {e.event_id}
                                                        </button>
                                                    </td>
                                                    <td>
                                                        {e.host}
                                                        <small>
                                                            {e.source}
                                                        </small>
                                                    </td>
                                                    <td>
                                                        <code>
                                                            {typeof e.payload
                                                                .action ===
                                                            "string"
                                                                ? e.payload
                                                                      .action
                                                                : e.category}
                                                        </code>
                                                    </td>
                                                    <td>
                                                        {new Date(
                                                            e.timestamp,
                                                        ).toLocaleTimeString()}
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={
                                                                alertIds.has(
                                                                    e.event_id,
                                                                )
                                                                    ? "status warn"
                                                                    : "status"
                                                            }
                                                        >
                                                            {alertIds.has(
                                                                e.event_id,
                                                            )
                                                                ? "Revisar"
                                                                : "Validado"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="icon"
                                                            aria-label={
                                                                "Detalle " +
                                                                e.event_id
                                                            }
                                                            onClick={() =>
                                                                setSelected(e)
                                                            }
                                                        >
                                                            <ArrowUpRight
                                                                size={17}
                                                            />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {!visible.length && (
                                    <div className="empty">
                                        <Activity size={30} />
                                        <h3>
                                            {report.received
                                                ? "Sin coincidencias"
                                                : "Tu primera señal empieza aquí"}
                                        </h3>
                                        <p>
                                            {report.received
                                                ? "Prueba otro filtro o término de búsqueda."
                                                : "Agrega un servidor Linux o importa un archivo JSON real para comenzar."}
                                        </p>
                                        {!report.received && (
                                            <div className="empty-actions">
                                                <button
                                                    className="primary"
                                                    onClick={() => setTab("Servidores")}
                                                >
                                                    <Server size={16} />
                                                    Configurar servidor
                                                </button>
                                                <button
                                                    onClick={() => input.current.click()}
                                                >
                                                    <Upload size={16} />
                                                    Importar eventos
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                                <footer>
                                    {visible.length} eventos visibles{" "}
                                    <span>
                                        Historial local · retención de 30 días
                                    </span>
                                </footer>
                            </section>
                            {!!report.rejected.length && (
                                <section className="panel rejects">
                                    <h2>Registros que necesitan corrección</h2>
                                    {report.rejected.map((r, i) => (
                                        <p key={i}>
                                            <code>Índice {r.index}</code>{" "}
                                            {r.reason}
                                        </p>
                                    ))}
                                </section>
                            )}
                        </>
                    )}
                    {tab === "Alertas" && (
                        <section className="panel alert-list">
                            <div className="panel-top">
                                <div>
                                    <h2>Cola de revisión</h2>
                                    <p>
                                        Un inicio de sesión fallido no demuestra
                                        un ataque.
                                    </p>
                                </div>
                                <span className="pill">
                                    {pendingAlertCount} pendientes
                                </span>
                                <div className="alert-filters">
                                    <label className="search">
                                        <Search size={16} />
                                        <input
                                            aria-label="Buscar alertas"
                                            placeholder="Buscar host o regla"
                                            value={alertQuery}
                                            onChange={(e) => setAlertQuery(e.target.value)}
                                        />
                                    </label>
                                    <select
                                        aria-label="Filtrar alertas por estado"
                                        value={alertFilter}
                                        onChange={(e) => setAlertFilter(e.target.value)}
                                    >
                                        <option>Todas</option>
                                        <option>Pendientes</option>
                                        <option>Revisadas</option>
                                    </select>
                                </div>
                            </div>
                            {visibleAlerts.map((a, i) => (
                                <article key={a.alert_id || i} className="alert-card">
                                    <div className="alert-icon">
                                        <Bell size={20} />
                                    </div>
                                    <div>
                                        <small>{a.rule_id} · INFORMATIVA · {reviewed.has(a.alert_id) ? "REVISADA" : "PENDIENTE"}</small>
                                        <h3>{a.host} · {a.count} intentos</h3>
                                        <p>{a.reason}</p>
                                    </div>
                                    <button
                                        disabled={!batchId || busy}
                                        onClick={() =>
                                            updateReview(
                                                a.alert_id,
                                                !reviewed.has(a.alert_id),
                                            )
                                        }
                                    >
                                        {reviewed.has(a.alert_id) ? (
                                            <RotateCcw size={16} />
                                        ) : (
                                            <Check size={16} />
                                        )}
                                        {reviewed.has(a.alert_id)
                                            ? "Reabrir"
                                            : "Marcar revisada"}
                                    </button>
                                </article>
                            ))}
                            {!report.alerts.length && (
                                <div className="empty">
                                    <Shield size={30} />
                                    <h3>No hay alertas en este lote</h3>
                                    <p>
                                        Las alertas aparecerán cuando los datos
                                        reales cumplan una regla de detección.
                                    </p>
                                </div>
                            )}
                            {!!report.alerts.length && !visibleAlerts.length && (
                                <div className="empty">
                                    <Search size={26} />
                                    <h3>No hay alertas que coincidan</h3>
                                    <p>Cambia el estado o el término de búsqueda.</p>
                                </div>
                            )}
                        </section>
                    )}
                    {tab === "Contrato" && (
                        <section className="panel contract">
                            <h2>Formato de eventos admitido</h2>
                            <p>
                                AEGIS acepta un objeto o una lista de objetos
                                JSON con los siete campos del contrato y
                                schema_version 1. Hasta 5.000 eventos y 2 MB
                                por carga.
                            </p>
                            <p>
                                El contrato se comparte entre el motor Python
                                y la biblioteca C# en
                                <code> dotnet/Aegis.Contracts</code>. Importa
                                un archivo JSON real desde Actividad.
                            </p>
                            <p>
                                Los registros inválidos se muestran como
                                rechazos y no generan alertas. No se crean
                                eventos de ejemplo en el espacio de trabajo.
                            </p>
                        </section>
                    )}
                    {tab === "Cuentas" && auth.user.role === "admin" && (
                        <>
                            <section className="panel account-panel">
                                <div className="panel-top">
                                    <div>
                                        <h2>Cuentas del laboratorio</h2>
                                        <p>
                                            Las cuentas comparten servidores,
                                            análisis e historial local.
                                        </p>
                                    </div>
                                </div>
                                <form className="account-form" onSubmit={addAccount}>
                                    <label>
                                        Usuario
                                        <input
                                            required
                                            minLength={3}
                                            maxLength={32}
                                            value={accountForm.username}
                                            onChange={(e) =>
                                                setAccountForm({
                                                    ...accountForm,
                                                    username: e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                    <label>
                                        Contraseña inicial
                                        <input
                                            type="password"
                                            required
                                            minLength={12}
                                            maxLength={128}
                                            autoComplete="new-password"
                                            value={accountForm.password}
                                            onChange={(e) =>
                                                setAccountForm({
                                                    ...accountForm,
                                                    password: e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                    <label>
                                        Rol
                                        <select
                                            value={accountForm.role}
                                            onChange={(e) =>
                                                setAccountForm({
                                                    ...accountForm,
                                                    role: e.target.value,
                                                })
                                            }
                                        >
                                            <option value="user">Analista</option>
                                            <option value="admin">Administración</option>
                                        </select>
                                    </label>
                                    <button className="primary" disabled={busy}>{busy ? "Creando…" : "Crear cuenta"}</button>
                                </form>
                                <div className="account-list">
                                    {users.map((account) => (
                                        <article className="server-card" key={account.id}>
                                            <div>
                                                <strong>{account.username}</strong>
                                                <small>
                                                    {account.role === "admin"
                                                        ? "Administración"
                                                        : "Analista"}
                                                </small>
                                            </div>
                                            <span className="pill">Cuenta local</span>
                                        </article>
                                    ))}
                                </div>
                            </section>
                            <section className="panel account-panel">
                                <div className="panel-top">
                                    <div>
                                        <h2>Registro de actividad</h2>
                                        <p>Acciones de sesión, configuración y revisión.</p>
                                    </div>
                                </div>
                                {audit.map((entry, index) => (
                                    <article className="audit-entry" key={`${entry.created_at}-${index}`}>
                                        <strong>{entry.action}</strong>
                                        <span>{entry.username || "Sistema"} · {entry.resource}</span>
                                        <time>{new Date(entry.created_at).toLocaleString()}</time>
                                    </article>
                                ))}
                                {!audit.length && (
                                    <div className="empty">
                                        <Activity size={26} />
                                        <h3>El registro comenzará con tus acciones</h3>
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                    {tab === "Servidores" && (
                        <section className="panel server-panel">
                            <div className="panel-top">
                                <div>
                                    <h2>Fuentes Linux por SSH</h2>
                                    <p>
                                        {auth.demoMode ? "Simula conexión SSH y eventos de autenticación con datos ficticios."
                                            : "Solo consulta journalctl de sshd; nunca ejecuta comandos configurables."}
                                    </p>
                                </div>
                            </div>
                            {auth.user.role === "admin" ? (
                                <form className="server-form" onSubmit={addServer}>
                                <label>
                                    ID
                                    <input
                                        required
                                        maxLength={32}
                                        pattern="[a-z0-9][a-z0-9\-]*"
                                        title="Usa minúsculas, números y guiones; por ejemplo ubuntu-lab."
                                        value={serverForm.id}
                                        disabled={Boolean(editingServer)}
                                        onChange={(e) =>
                                            setServerForm({
                                                ...serverForm,
                                                id: e.target.value,
                                            })
                                        }
                                        placeholder="ubuntu-lab"
                                    />
                                </label>
                                <label>
                                    Host o IP
                                    <input
                                        required
                                        value={serverForm.hostname}
                                        onChange={(e) =>
                                            setServerForm({
                                                ...serverForm,
                                                hostname: e.target.value,
                                            })
                                        }
                                        placeholder="192.168.1.50"
                                    />
                                </label>
                                <label>
                                    Usuario SSH
                                    <input
                                        required
                                        value={serverForm.username}
                                        onChange={(e) =>
                                            setServerForm({
                                                ...serverForm,
                                                username: e.target.value,
                                            })
                                        }
                                        placeholder="aegis-reader"
                                    />
                                </label>
                                <label>
                                    Puerto
                                    <input
                                        type="number"
                                        min="1"
                                        max="65535"
                                        value={serverForm.port}
                                        onChange={(e) =>
                                            setServerForm({
                                                ...serverForm,
                                                port: e.target.value,
                                            })
                                        }
                                    />
                                </label>
                                <label className="key-path">
                                    Clave privada (opcional)
                                    <input
                                        value={serverForm.key_file}
                                        onChange={(e) =>
                                            setServerForm({
                                                ...serverForm,
                                                key_file: e.target.value,
                                            })
                                        }
                                        placeholder="Ruta en AEGIS; vacío = agente o claves de ~/.ssh"
                                    />
                                </label>
                                <button className="primary" type="submit" disabled={busy}>
                                    {busy ? "Guardando…" : editingServer ? "Guardar cambios" : "Agregar servidor"}
                                </button>
                                {editingServer && <button type="button" onClick={() => {
                                    setEditingServer(null);
                                    setServerForm({id: "", hostname: "", port: "22", username: "", key_file: ""});
                                }}>Cancelar edición</button>}
                                {editingServer && <small>Clave vacía: conservar la clave configurada.</small>}
                                </form>
                            ) : (
                                <p className="server-safety">
                                    Solo una cuenta administradora puede agregar o
                                    modificar la configuración de servidores.
                                </p>
                            )}
                            {!auth.demoMode && <label className="server-passphrase">
                                Frase de la clave SSH (solo esta conexión)
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    value={serverPassphrase}
                                    onChange={(e) =>
                                        setServerPassphrase(e.target.value)
                                    }
                                    placeholder="No se guarda en AEGIS"
                                />
                            </label>}
                            <label className="server-passphrase">
                                Intervalo de consulta
                                <select
                                    value={sinceHours}
                                    onChange={(e) => setSinceHours(e.target.value)}
                                >
                                    <option value="1">Última hora</option>
                                    <option value="6">Últimas 6 horas</option>
                                    <option value="24">Últimas 24 horas</option>
                                </select>
                            </label>
                            {!auth.demoMode && <p className="server-safety">
                                La huella debe estar previamente verificada en{" "}
                                <code>~/.ssh/known_hosts</code>. No se guardan
                                contraseñas ni claves privadas en AEGIS. Revisa
                                la guía antes de conectar un servidor real.
                            </p>}
                            <div className="server-tools">
                                <input aria-label="Buscar servidor" placeholder="Buscar por ID, host o usuario" value={serverQuery} onChange={e => setServerQuery(e.target.value)} />
                                <label><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Ver archivados</label>
                                <button disabled={busy} onClick={refreshServers}>Actualizar lista</button>
                            </div>
                            {servers.filter(server => Boolean(server.archived) === showArchived && `${server.id} ${server.hostname} ${server.username}`.toLowerCase().includes(serverQuery.toLowerCase())).map((server) => (
                                <article className="server-card" key={server.id}>
                                    <div>
                                        <strong>{server.id}</strong>
                                        <small>
                                            {server.username}@{server.hostname}:{server.port}
                                        </small>
                                        {serverChecks[server.id] && <small role="status" className={serverChecks[server.id].ok ? "" : "error"}>
                                            {serverChecks[server.id].time} · {serverChecks[server.id].text}
                                        </small>}
                                    </div>
                                    {!server.archived && auth.user.role === "admin" && <button disabled={busy} onClick={() => {
                                        setEditingServer(server.id);
                                        setServerForm({...server, port: String(server.port), key_file: ""});
                                        setError("");
                                        setNotice("Edita los datos y pulsa Guardar cambios.");
                                        document.querySelector(".server-form")?.scrollIntoView({behavior: "smooth", block: "center"});
                                    }}>Editar</button>}
                                    <button
                                        disabled={busy || server.archived}
                                        onClick={() => collectServer(server, true)}
                                    >
                                        {serverAction?.id === server.id && serverAction.testOnly ? "Probando…" : "Probar conexión"}
                                    </button>
                                    <button
                                        disabled={busy || server.archived}
                                        onClick={() => collectServer(server)}
                                    >
                                        {serverAction?.id === server.id && !serverAction.testOnly ? "Consultando…" : "Consultar eventos"}
                                    </button>
                                    {auth.user.role === "admin" && <button disabled={busy} onClick={() => archiveServer(server)}>{server.archived ? "Restaurar" : "Archivar"}</button>}
                                </article>
                            ))}
                            {!servers.some(server => Boolean(server.archived) === showArchived && `${server.id} ${server.hostname} ${server.username}`.toLowerCase().includes(serverQuery.toLowerCase())) && (
                                <div className="empty">
                                    <Server size={30} />
                                    <h3>No hay servidores en esta vista</h3>
                                    <p>Revisa la búsqueda o cambia entre activos y archivados.</p>
                                </div>
                            )}
                        </section>
                    )}
                    {tab === "Seguridad" && <SecurityCenter apiFetch={apiFetch} onSession={result => setAuth(previous => ({...previous, user: result.user, csrfToken: result.csrf_token}))} />}
                    <div className="bottom-note">
                        <Shield size={14} /> Procesamiento local · Datos
                        cifrados · Sin monitoreo de este equipo
                    </div>
                    <p className="project-credit">Desarrollado por el equipo de Web Scanner · Proyecto relacionado · Enlace oficial próximamente.</p>
                </section>
            </main>
            {selected && (
                <div
                    className="modal-backdrop"
                    onClick={() => setSelected(null)}
                >
                    <section
                        className="modal"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Detalle del evento"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="panel-top">
                            <div>
                                <small>INSPECCIÓN DE EVENTO</small>
                                <h2>{selected.event_id}</h2>
                            </div>
                            <button
                                ref={close}
                                onClick={() => setSelected(null)}
                                aria-label="Cerrar detalle"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <pre>{JSON.stringify(selected, null, 2)}</pre>
                        <p>
                            {alertIds.has(selected.event_id)
                                ? "AEGIS-AUTH-001: intento de autenticación fallido. Requiere revisión humana."
                                : "Evento válido sin coincidencias en las reglas configuradas."}
                        </p>
                    </section>
                </div>
            )}
        </div>
    );
}
createRoot(document.getElementById("root")).render(<App />);
