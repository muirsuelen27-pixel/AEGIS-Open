import React, {useMemo, useState} from 'react';
import {Pressable,ScrollView,Text} from 'react-native';
import {router} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {Empty, Field, Item, Screen, Section, styles} from '../../ui/Atoms';
import {C,dateLabel} from '../../ui/theme';

export default function Events() {
  const {workspace}=useAegis(); const [query,setQuery]=useState('');const [host,setHost]=useState('Todos');const [category,setCategory]=useState('Todos');
  const all=workspace?.batch.report?.events||[];
  const hosts=['Todos',...new Set(all.map(event=>event.host))];const categories=['Todos',...new Set(all.map(event=>event.category))];
  const events=useMemo(()=>(workspace?.batch.report?.events||[]).filter(e=>(host==='Todos'||e.host===host)&&(category==='Todos'||e.category===category)&&`${e.host} ${e.category} ${e.event_id} ${JSON.stringify(e.payload)}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.timestamp.localeCompare(a.timestamp)),[workspace,query,host,category]);
  return <Screen title="Eventos" eyebrow="REGISTRO CRONOLÓGICO" refresh>
    <Field label="BUSCAR POR SERVIDOR, TIPO O CONTENIDO" value={query} onChangeText={setQuery} placeholder="Buscar eventos" />
    <Text style={styles.fieldLabel}>SERVIDOR</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{hosts.map(value=><Pressable key={value} onPress={()=>setHost(value)} style={{backgroundColor:host===value?C.cyan:C.panel2,borderRadius:99,paddingHorizontal:14,paddingVertical:9}}><Text style={{color:host===value?C.bg:C.text,fontWeight:'700'}}>{value}</Text></Pressable>)}</ScrollView>
    <Text style={styles.fieldLabel}>TIPO DE EVENTO</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{categories.map(value=><Pressable key={value} onPress={()=>setCategory(value)} style={{backgroundColor:category===value?C.cyan:C.panel2,borderRadius:99,paddingHorizontal:14,paddingVertical:9}}><Text style={{color:category===value?C.bg:C.text,fontWeight:'700'}}>{value}</Text></Pressable>)}</ScrollView>
    <Section title="Último lote" right={`${events.length} eventos`}/>
    {events.length? events.slice(0,150).map(event=><Item key={event.event_id} title={event.category} subtitle={`${event.host} · ${dateLabel(event.timestamp)}`} side="DETALLE" onPress={()=>router.push({pathname:'/event/[id]',params:{id:event.event_id}})}/>):<Empty title="Sin resultados" detail="Cambia la búsqueda o carga un informe con eventos."/>}
    {events.length>150 && <Text style={styles.muted}>Se muestran los 150 eventos más recientes de este lote.</Text>}
  </Screen>;
}
