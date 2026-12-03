import React, {useState} from 'react';
import {Pressable, Text} from 'react-native';
import {router} from 'expo-router';
import {useAegis, message} from '../../state/AegisContext';
import {Button, Empty, GlassCard, Item, Screen, Section, styles} from '../../ui/Atoms';
import {C, dateLabel} from '../../ui/theme';
import {ChangePassword} from '../../ui/ChangePassword';
import {ImportEvents} from '../../ui/ImportEvents';
import {Accounts} from '../../ui/Accounts';

type Page='menu'|'reports'|'audit'|'settings'|'accounts';
export default function More() {
  const aegis=useAegis(); const [page,setPage]=useState<Page>('menu'); const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function run(action:()=>Promise<unknown>) {setBusy(true);setNotice('');try{await action();}catch(e){setNotice(message(e));}finally{setBusy(false);}}
  return <Screen title={page==='menu'?'Explorar':page==='reports'?'Informes':page==='audit'?'Auditoría':page==='accounts'?'Cuentas':'Configuración'} eyebrow="AEGIS / MOBILE" refresh={page==='reports'||page==='audit'}>
    {page!=='menu'&&<Pressable onPress={()=>setPage('menu')}><Text style={{color:C.cyan,fontWeight:'700'}}>← Volver</Text></Pressable>}
    {notice? <Text style={styles.error}>{notice}</Text>:null}
    {page==='menu'&& <><GlassCard style={{gap:8}}><Text style={styles.sectionTitle}>AEGIS Mobile</Text><Text style={styles.muted}>Observabilidad defensiva desde el teléfono. Solo consultas y revisión humana.</Text></GlassCard>
      <Item title="Informes" subtitle="Historial, PDF y exportación cifrada" side="ABRIR" onPress={()=>setPage('reports')}/>
      {aegis.session?.user.role==='admin'||aegis.mode==='demo'?<Item title="Auditoría" subtitle="Actividad administrativa y de sesiones" side="ABRIR" onPress={()=>setPage('audit')}/>:null}
      {aegis.mode==='live'&&<Item title="Importar eventos" subtitle="Analizar un archivo JSON autorizado" side="ABRIR" onPress={()=>setPage('reports')}/>}
      {aegis.session?.user.role==='admin'&&<Item title="Cuentas" subtitle="Crear usuarios y consultar roles" side="ABRIR" onPress={()=>setPage('accounts')}/>}
      <Item title="Configuración" subtitle="Cuenta, sesión y seguridad" side="ABRIR" onPress={()=>setPage('settings')}/></>}
    {page==='reports'&&<><ImportEvents/><Section title="Historial" right={`${aegis.workspace?.history.length||0} informes`}/>
      {(aegis.workspace?.history||[]).map(h=><Item key={h.batch_id} title={`Informe #${h.batch_id}`} subtitle={`${h.source} · ${dateLabel(h.processed_at)} · ${h.received} eventos`} side={aegis.workspace?.batch.batch_id===h.batch_id?'ABIERTO':'VER'} onPress={()=>run(()=>aegis.openBatch(h.batch_id))}/>)}
      {!aegis.workspace?.history.length&&<Empty title="Aún no hay informes" detail="Los informes aparecerán cuando se analice un lote en AEGIS."/>}
      {aegis.workspace?.batch.batch_id && <GlassCard style={{gap:12}}><Text style={styles.sectionTitle}>Informe abierto #{aegis.workspace.batch.batch_id}</Text><Text style={styles.muted}>{aegis.workspace.batch.report?.source} · {aegis.workspace.batch.report?.alerts.length||0} alertas · {aegis.workspace.batch.report?.rejected.length||0} rechazados</Text>
      {aegis.mode==='live'?<><Button label="Compartir PDF" busy={busy} onPress={()=>run(()=>aegis.exportReport(aegis.workspace!.batch.batch_id!,'pdf'))}/><Button label="Compartir informe cifrado" secondary busy={busy} onPress={()=>run(()=>aegis.exportReport(aegis.workspace!.batch.batch_id!,'aegis'))}/></>:<Text style={styles.muted}>La demo no genera ni comparte informes. La exportación está disponible al conectar con AEGIS real.</Text>}</GlassCard>}</>}
    {page==='audit'&&<><Section title="Actividad registrada" right={aegis.mode==='demo'?'FICTICIA':'SOLO ADMIN'}/>
      {aegis.mode==='live'&&aegis.session?.user.role!=='admin'?<Empty title="Acceso restringido"/>:(aegis.workspace?.audit||[]).map((entry,index)=><Item key={`${entry.created_at}-${index}`} title={entry.action} subtitle={`${entry.username||'Sistema'} · ${entry.resource} · ${dateLabel(entry.created_at)}`} />)}
      {!aegis.workspace?.audit.length&&<Empty title="No hay registros visibles"/>}</>}
    {page==='accounts'&&<Accounts/>}
    {page==='settings'&&<><GlassCard style={{gap:8}}><Text style={styles.sectionTitle}>{aegis.session?.user.username||'Visitante de demo'}</Text><Text style={styles.muted}>Rol: {aegis.session?.user.role==='admin'?'Administrador':aegis.mode==='demo'?'Simulación':'Analista'}</Text><Text style={styles.muted}>Modo: {aegis.mode==='demo'?'Privado y ficticio':'Backend real'}</Text>{aegis.session&&<Text style={styles.muted}>Servidor: {aegis.session.baseUrl}</Text>}</GlassCard>
      <GlassCard style={{gap:13}}><Text style={styles.sectionTitle}>Seguridad de sesión</Text><Text style={styles.muted}>La sesión real se conserva en el almacén seguro del dispositivo. Face ID o huella se configuran al iniciar sesión cuando el dispositivo lo permite.</Text>
      {aegis.mode==='live'&&<Button label="Cerrar otras sesiones" secondary busy={busy} onPress={()=>run(async()=>{const count=await aegis.revokeOthers();setNotice(`${count} sesiones cerradas.`);})}/>}</GlassCard>
      {aegis.mode==='live'&&<ChangePassword/>}
      <GlassCard style={{gap:9}}><Text style={styles.sectionTitle}>Notificaciones</Text><Text style={styles.muted}>Avisos discretos de alertas nuevas mientras la app está abierta y sincroniza cada minuto. No se muestran datos sensibles en la pantalla bloqueada. Las notificaciones con la app cerrada requieren un servicio push futuro.</Text>
        {aegis.mode==='live'&&!aegis.session?.demo_mode&&<Button label={aegis.notificationsEnabled?'Desactivar avisos':'Activar avisos'} secondary busy={busy} onPress={()=>run(()=>aegis.setNotificationsEnabled(!aegis.notificationsEnabled))}/>}</GlassCard>
      <Button label={aegis.mode==='demo'?'Salir de la demo':'Cerrar sesión'} secondary onPress={()=>run(async()=>{await aegis.leave();router.replace('/');})}/></>}
  </Screen>;
}
