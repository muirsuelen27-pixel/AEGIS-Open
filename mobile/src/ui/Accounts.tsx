import React, {useEffect, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import type {Account} from '../models';
import {AegisApi} from '../services/api';
import {useAegis, message} from '../state/AegisContext';
import {Button, Field, GlassCard, Item, styles} from './Atoms';
import {C} from './theme';

export function Accounts() {
  const {session} = useAegis();
  const [users, setUsers] = useState<Account[]>([]);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Account['role']>('user');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {if (session?.user.role === 'admin') new AegisApi(session).users().then(setUsers).catch(error=>setNotice(message(error)));}, [session]);
  if (!session || session.user.role !== 'admin') return null;
  async function create() {
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(name)) {setNotice('Usa un usuario de 3 a 32 caracteres.');return;}
    if (password.length < 12 || password.length > 128) {setNotice('La contraseña debe tener entre 12 y 128 caracteres.');return;}
    setBusy(true); setNotice('');
    try {
      await new AegisApi(session!).createUser(name, password, role);
      setUsers(await new AegisApi(session!).users());
      setName(''); setPassword(''); setNotice('Cuenta creada.');
    } catch (error) {setNotice(message(error));}
    finally {setBusy(false);}
  }
  return <View style={{gap:14}}>
    <GlassCard style={{gap:13}}>
      <Text style={styles.sectionTitle}>Nueva cuenta</Text>
      <Text style={styles.muted}>Solo los administradores pueden crear cuentas. Entrega la contraseña inicial por un canal privado.</Text>
      <Field label="USUARIO" value={name} onChangeText={setName} placeholder="nombre de usuario"/>
      <Field label="CONTRASEÑA INICIAL" value={password} onChangeText={setPassword} secureTextEntry placeholder="12 caracteres o más"/>
      <View style={{flexDirection:'row',gap:12}}>
        {(['user','admin'] as const).map(value=><Pressable key={value} onPress={()=>setRole(value)} accessibilityRole="radio" accessibilityState={{selected:role===value}} style={{padding:11,borderRadius:12,backgroundColor:role===value?C.cyan:C.panel2}}><Text style={{color:role===value?C.bg:C.text}}>{value==='admin'?'Administrador':'Analista'}</Text></Pressable>)}
      </View>
      <Button label="Crear cuenta" busy={busy} onPress={create}/>
      {!!notice && <Text style={{color:C.cyan}}>{notice}</Text>}
    </GlassCard>
    {users.map(user=><Item key={user.id} title={user.username} side={user.role==='admin'?'ADMIN':'ANALISTA'}/>)}
  </View>;
}
