import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {router} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {Empty, GlassCard, Item, Pill, Screen, Section, styles} from '../../ui/Atoms';
import {C, dateLabel, severityColor} from '../../ui/theme';

function Metric({label,value,color=C.text}: {label:string;value:string|number;color?:string}) {return <View style={{flex:1,minWidth:125,gap:8}}><Text style={styles.muted}>{label}</Text><Text style={{color,fontSize:28,fontWeight:'800'}}>{value}</Text></View>;}
export default function Dashboard() {
  const {workspace, mode, session, lastSync} = useAegis();
  const simulated = mode === 'demo' || session?.demo_mode;
  const report = workspace?.batch.report; const alerts = report?.alerts || []; const events = report?.events || [];
  const active = alerts.filter(a=>!workspace?.batch.reviewed.includes(a.alert_id));
  return <Screen title="Centro de control" eyebrow="SITUACIÓN ACTUAL" refresh>
    <GlassCard style={{gap:16}}><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={{color:C.text,fontSize:19,fontWeight:'700'}}>Estado AEGIS</Text><Pill label={simulated?'SIMULACIÓN':'EN LÍNEA'} color={simulated?C.amber:C.green}/></View>
      <Text style={styles.muted}>{simulated?'Entorno privado de entrenamiento. Ninguna información proviene de servidores reales.':'Conectado al backend autorizado. Los datos corresponden al último lote procesado.'}</Text>
      <Text style={{color:C.muted,fontSize:11}}>Última sincronización: {lastSync?.toLocaleTimeString('es') || 'Pendiente'}</Text></GlassCard>
    <GlassCard><View style={{flexDirection:'row',flexWrap:'wrap',gap:20}}><Metric label="Alertas por revisar" value={active.length} color={active.length?C.amber:C.green}/><Metric label="Eventos del lote" value={events.length}/><Metric label="Servidores" value={workspace?.servers.filter(s=>!s.archived).length||0}/><Metric label="Informes" value={workspace?.history.length||0}/></View></GlassCard>
    <Section title="Alertas recientes" right={`${active.length} pendientes`}/>
    {active.length ? active.slice(0,4).map(alert=><Item key={alert.alert_id} title={alert.reason.split('.')[0]} subtitle={`${alert.host} · ${alert.count} eventos · ${alert.rule_id}`} side={alert.severity.toUpperCase()} color={severityColor(alert.severity)} onPress={()=>router.push({pathname:'/alert/[id]',params:{id:alert.alert_id}})}/>) : <Empty title="Sin alertas pendientes" detail={report?'Todas las alertas de este lote están revisadas.':'Aún no hay un lote analizado.'}/>}
    <Section title="Actividad reciente" />
    {events.length ? events.slice(-3).reverse().map(event=><Item key={event.event_id} title={event.category} subtitle={`${event.host} · ${dateLabel(event.timestamp)}`} side="VER" onPress={()=>router.push({pathname:'/event/[id]',params:{id:event.event_id}})}/>) : <Empty title="Sin eventos" detail="Importa o recopila eventos desde la plataforma AEGIS."/>}
    <Pressable onPress={()=>router.push('/(tabs)/alerts')}><Text style={{color:C.cyan,textAlign:'center',fontWeight:'700',padding:10}}>Abrir centro de alertas →</Text></Pressable>
  </Screen>;
}
