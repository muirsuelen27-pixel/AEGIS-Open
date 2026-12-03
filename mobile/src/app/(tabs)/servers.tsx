import React from 'react';
import {router} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {Button,Empty, Item, Screen, Section} from '../../ui/Atoms';
import {C} from '../../ui/theme';

export default function Servers() {
  const {workspace,mode,session,serverChecks} = useAegis(); const servers=workspace?.servers||[]; const simulated=mode==='demo'||!!session?.demo_mode;
  return <Screen title="Servidores" eyebrow="EQUIPOS AUTORIZADOS" refresh>
    <Section title="Inventario" right={`${servers.filter(s=>!s.archived).length} activos`}/>
    {mode==='live'&&session?.user.role==='admin'&&<Button label="Agregar servidor" onPress={()=>router.push('/server/new')}/>}
    {servers.length?servers.map(server=><Item key={server.id} title={server.id} subtitle={`${server.hostname}:${server.port} · ${server.username}${server.archived?' · Archivado':''}`} side={simulated?'SIMULADO':server.archived?'ARCHIVADO':serverChecks[server.id]?(serverChecks[server.id].connected?'CONECTADO':'SIN CONEXIÓN'):'SIN COMPROBAR'} color={server.archived?C.muted:simulated?C.amber:serverChecks[server.id]?(serverChecks[server.id].connected?C.green:C.red):C.cyan} onPress={()=>router.push({pathname:'/server/[id]',params:{id:server.id}})}/>):<Empty title="Todavía no hay servidores" detail="Agrega equipos autorizados desde la consola web de AEGIS."/>}
  </Screen>;
}
