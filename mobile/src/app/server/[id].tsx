import React,{useState} from 'react';
import {Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {useAegis,message} from '../../state/AegisContext';
import {AegisApi} from '../../services/api';
import {Button,Empty,GlassCard,Pill,Screen,Section,styles} from '../../ui/Atoms';
import {C,dateLabel} from '../../ui/theme';
import {ServerForm} from '../../ui/ServerForm';

export default function ServerDetail(){
  const {id}=useLocalSearchParams<{id:string}>();const aegis=useAegis();const [busy,setBusy]=useState(false);const [result,setResult]=useState('');const [error,setError]=useState('');const [editing,setEditing]=useState(false);
  const server=aegis.workspace?.servers.find(s=>s.id===id);const simulated=aegis.mode==='demo'||!!aegis.session?.demo_mode;const admin=aegis.mode==='live'&&aegis.session?.user.role==='admin';
  async function action(kind:'test'|'collect'){
    if(!aegis.session||!server)return;setBusy(true);setError('');setResult('');
    try{const api=new AegisApi(aegis.session);if(kind==='test'){const reply=await api.probe(server.id);aegis.recordServerCheck(server.id,reply);setResult(reply.message|| (reply.connected?'Conexión correcta':'No se pudo conectar'));}else{const batch=await api.collect(server.id);await aegis.refresh();setResult(`Se creó el informe #${batch.batch_id} con ${batch.report?.events.length||0} eventos.`);}}
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  async function archive(){if(!server||!aegis.session)return;setBusy(true);setError('');setResult('');
    try{await new AegisApi(aegis.session).setServerArchived(server.id,!server.archived);await aegis.refresh();setResult(server.archived?'Servidor restaurado.':'Servidor archivado.');}
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <Screen title="Servidor" eyebrow={id||'EQUIPO'}><Button label="← Volver" secondary onPress={()=>router.back()}/>
    {server?<><GlassCard style={{gap:12}}><Text style={{color:C.text,fontSize:24,fontWeight:'800'}}>{server.id}</Text><Text style={styles.muted}>Dirección: {server.hostname}:{server.port}</Text><Text style={styles.muted}>Usuario SSH: {server.username}</Text><Text style={styles.muted}>Última comprobación: {dateLabel(aegis.serverChecks[server.id]?.checkedAt||server.checked_at)}</Text><Pill label={server.archived?'ARCHIVADO':simulated?'SERVIDOR SIMULADO':aegis.serverChecks[server.id]?(aegis.serverChecks[server.id].connected?'CONECTADO':'SIN CONEXIÓN'):'SIN COMPROBAR'} color={server.archived?C.muted:simulated?C.amber:aegis.serverChecks[server.id]?(aegis.serverChecks[server.id].connected?C.green:C.red):C.cyan}/></GlassCard>
      <Section title="Acciones de lectura"/>
      {aegis.mode==='live'&&!server.archived?<><Button label={simulated?'Comprobar SSH simulado':'Comprobar SSH'} busy={busy} onPress={()=>action('test')}/><Button label={simulated?'Recopilar eventos simulados':'Recopilar última hora'} secondary busy={busy} onPress={()=>action('collect')}/></>:<Empty title={server.archived?'Servidor archivado':'Escenario ficticio'} detail={server.archived?'Restáuralo desde la consola web para volver a consultarlo.':'Las acciones SSH no se ejecutan en la demo privada.'}/>}
      {admin&&<><Section title="Administración"/><Button label={editing?'Cerrar edición':'Editar servidor'} secondary onPress={()=>setEditing(!editing)}/>
        {editing&&<GlassCard><ServerForm server={server} onSubmit={async value=>{await new AegisApi(aegis.session!).updateServer(server.id,value);await aegis.refresh();setEditing(false);setResult('Servidor actualizado.');}}/></GlassCard>}
        <Button label={server.archived?'Restaurar servidor':'Archivar servidor'} secondary busy={busy} onPress={archive}/></>}
      {result?<GlassCard><Text style={{color:C.green}}>{result}</Text></GlassCard>:null}{error?<Text style={styles.error}>{error}</Text>:null}
      <Text style={styles.muted}>AEGIS consulta registros Linux autorizados. No realiza cambios en el servidor ni respuestas automáticas.</Text>
    </>:<Empty title="Servidor no disponible"/>}
  </Screen>;
}
