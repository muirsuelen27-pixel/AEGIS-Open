import React, {useState} from 'react';
import {Text} from 'react-native';
import {router, useLocalSearchParams} from 'expo-router';
import {useAegis, message} from '../../state/AegisContext';
import {Button, Empty, GlassCard, Item, Pill, Screen, Section, styles} from '../../ui/Atoms';
import {C, severityColor} from '../../ui/theme';

export default function AlertDetail() {
  const {id}=useLocalSearchParams<{id:string}>(); const aegis=useAegis(); const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const alert=aegis.workspace?.batch.report?.alerts.find(a=>a.alert_id===id); const reviewed=aegis.workspace?.batch.reviewed.includes(id);
  if (!alert)return <Screen title="Alerta"><Empty title="Alerta no disponible"/><Button label="Volver" secondary onPress={()=>router.back()}/></Screen>;
  const evidence=aegis.workspace?.batch.report?.events.filter(e=>alert.event_ids.includes(e.event_id))||[];
  async function toggle(){setBusy(true);setError('');try{await aegis.review(alert!.alert_id,!reviewed);}catch(e){setError(message(e));}finally{setBusy(false);}}
  return <Screen title="Detalle de alerta" eyebrow={alert.alert_id}>
    <Button label="← Volver" secondary onPress={()=>router.back()}/>
    <GlassCard style={{gap:15}}><Pill label={alert.severity.toUpperCase()} color={severityColor(alert.severity)}/><Text style={{color:C.text,fontSize:22,fontWeight:'700'}}>{alert.reason}</Text>
      <Text style={styles.muted}>Servidor: {alert.host}</Text><Text style={styles.muted}>Regla: {alert.rule_id}</Text><Text style={styles.muted}>Señal: {alert.count} eventos en {alert.window_minutes} minutos (umbral {alert.threshold})</Text>
      {typeof alert.confidence==='number'&&<Text style={styles.muted}>Confianza: {Math.round(alert.confidence*100)}%</Text>}
      <Pill label={reviewed?'REVISADA':'PENDIENTE'} color={reviewed?C.green:C.amber}/></GlassCard>
    {error?<Text style={styles.error}>{error}</Text>:null}
    <Button label={reviewed?'Reabrir alerta':'Marcar como revisada'} busy={busy} onPress={toggle}/>
    <Section title="Evidencia original" right={`${evidence.length} eventos`}/>
    {evidence.map(e=><Item key={e.event_id} title={e.category} subtitle={`${e.host} · ${e.timestamp}`} side="VER" onPress={()=>router.push({pathname:'/event/[id]',params:{id:e.event_id}})}/>)}
    {!evidence.length&&<Empty title="Evidencia no incluida en este lote"/>}
  </Screen>;
}
