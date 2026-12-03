import React, {useState} from 'react';
import {ScrollView, Text, Pressable} from 'react-native';
import {router} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {Empty, Item, Screen, Section} from '../../ui/Atoms';
import {C, severityColor} from '../../ui/theme';

const choices = ['Todas','Pendientes','Críticas','Altas','Advertencias','Revisadas'];
export default function Alerts() {
  const {workspace} = useAegis(); const [filter,setFilter]=useState('Pendientes');
  const alerts = (workspace?.batch.report?.alerts||[]).filter(a=>{
    const reviewed = workspace?.batch.reviewed.includes(a.alert_id);
    return filter==='Todas'||(filter==='Pendientes'&&!reviewed)||(filter==='Revisadas'&&reviewed)||(filter==='Críticas'&&a.severity==='critical')||(filter==='Altas'&&a.severity==='high')||(filter==='Advertencias'&&a.severity==='warning');
  });
  return <Screen title="Alertas" eyebrow="EXPLICABLES Y AUDITABLES" refresh>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{choices.map(c=><Pressable key={c} onPress={()=>setFilter(c)} style={{backgroundColor:filter===c?C.cyan:C.panel2,borderRadius:99,paddingHorizontal:15,paddingVertical:10}}><Text style={{color:filter===c?C.bg:C.text,fontWeight:'700',fontSize:12}}>{c}</Text></Pressable>)}</ScrollView>
    <Section title="Resultado" right={`${alerts.length} alertas`}/>
    {alerts.length? alerts.map(alert=><Item key={alert.alert_id} title={alert.reason.split('.')[0]} subtitle={`${alert.host} · ${alert.event_ids.length} evidencias · ${workspace?.batch.reviewed.includes(alert.alert_id)?'Revisada':'Pendiente'}`} side={alert.severity.toUpperCase()} color={severityColor(alert.severity)} onPress={()=>router.push({pathname:'/alert/[id]',params:{id:alert.alert_id}})}/>) : <Empty title="No hay alertas en este filtro" detail="Prueba otro filtro o sincroniza los datos."/>}
  </Screen>;
}
