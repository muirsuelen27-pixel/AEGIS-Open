import React from 'react';
import {Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {Button, Empty, GlassCard, Screen, Section, styles} from '../../ui/Atoms';
import {C, dateLabel} from '../../ui/theme';

export default function EventDetail(){const {id}=useLocalSearchParams<{id:string}>();const {workspace}=useAegis();const event=workspace?.batch.report?.events.find(e=>e.event_id===id);
  return <Screen title="Detalle de evento" eyebrow={id||'EVENTO'}><Button label="← Volver" secondary onPress={()=>router.back()}/>
    {event?<><GlassCard style={{gap:10}}><Text style={styles.sectionTitle}>{event.category}</Text><Text style={styles.muted}>Servidor: {event.host}</Text><Text style={styles.muted}>Origen: {event.source}</Text><Text style={styles.muted}>Fecha: {dateLabel(event.timestamp)}</Text><Text style={styles.muted}>Esquema: {event.schema_version}</Text></GlassCard>
      <Section title="Datos originales"/><GlassCard><Text selectable style={{color:C.text,fontFamily:'monospace',fontSize:12,lineHeight:19}}>{JSON.stringify(event.payload,null,2)}</Text></GlassCard></>:<Empty title="Evento no disponible"/>}
  </Screen>;
}
