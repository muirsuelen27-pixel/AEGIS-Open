import React from 'react';
import {router} from 'expo-router';
import {useAegis} from '../../state/AegisContext';
import {AegisApi} from '../../services/api';
import {Button,Empty,GlassCard,Screen} from '../../ui/Atoms';
import {ServerForm} from '../../ui/ServerForm';

export default function NewServer(){
  const aegis=useAegis();
  return <Screen title="Nuevo servidor" eyebrow="CONFIGURACIÓN ADMINISTRATIVA">
    <Button label="← Volver" secondary onPress={()=>router.back()}/>
    {aegis.mode==='live'&&aegis.session?.user.role==='admin'?<GlassCard><ServerForm onSubmit={async value=>{await new AegisApi(aegis.session!).createServer(value);await aegis.refresh();router.back();}}/></GlassCard>:<Empty title="Acceso restringido" detail="Solo una cuenta administradora conectada al backend puede agregar servidores."/>}
  </Screen>;
}
