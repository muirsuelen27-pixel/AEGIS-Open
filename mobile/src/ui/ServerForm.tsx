import React, {useState} from 'react';
import {Text, View} from 'react-native';
import type {ServerRecord} from '../models';
import {message} from '../state/AegisContext';
import {Button, Field, styles} from './Atoms';

export type ServerFormValue = {id:string;hostname:string;port:number;username:string};
export function ServerForm({server,onSubmit}: {server?:ServerRecord;onSubmit:(value:ServerFormValue)=>Promise<void>}) {
  const [id,setId]=useState(server?.id||''); const [hostname,setHostname]=useState(server?.hostname||'');
  const [port,setPort]=useState(String(server?.port||22)); const [username,setUsername]=useState(server?.username||'');
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  async function submit(){setError('');
    if(!/^[a-z0-9][a-z0-9-]{0,31}$/.test(id))return setError('El ID debe tener hasta 32 caracteres: minúsculas, números y guiones.');
    if(!hostname.trim()||hostname.length>253)return setError('Introduce un nombre de host o IP válido.');
    if(!/^\d+$/.test(port)||Number(port)<1||Number(port)>65535)return setError('El puerto debe estar entre 1 y 65535.');
    if(!/^[a-z_][a-z0-9_-]{0,31}\$?$/.test(username))return setError('El usuario Linux no es válido.');
    setBusy(true);try{await onSubmit({id,hostname:hostname.trim(),port:Number(port),username});}catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <View style={{gap:15}}>
    {!server&&<Field label="ID DEL SERVIDOR" value={id} onChangeText={setId} placeholder="web-prod-01"/>}
    <Field label="NOMBRE O IP" value={hostname} onChangeText={setHostname} placeholder="192.168.1.50"/>
    <Field label="PUERTO SSH" value={port} onChangeText={setPort} placeholder="22"/>
    <Field label="USUARIO LINUX" value={username} onChangeText={setUsername} placeholder="aegis-reader"/>
    <Text style={styles.muted}>La clave SSH y la confianza del host se gestionan en el ordenador. La app no guarda claves privadas.</Text>
    {error?<Text style={styles.error}>{error}</Text>:null}
    <Button label={server?'Guardar cambios':'Agregar servidor'} busy={busy} onPress={submit}/>
  </View>;
}

