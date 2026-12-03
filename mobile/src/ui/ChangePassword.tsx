import React, {useState} from 'react';
import {Text, View} from 'react-native';
import {useAegis, message} from '../state/AegisContext';
import {Button, Field, GlassCard, styles} from './Atoms';

export function ChangePassword(){
  const aegis=useAegis();const [open,setOpen]=useState(false);const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [again,setAgain]=useState('');const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');
  async function submit(){setNotice('');if(next.length<12||next.length>128)return setNotice('La nueva contraseña debe tener entre 12 y 128 caracteres.');
    if(next!==again)return setNotice('Las contraseñas nuevas no coinciden.');if(current===next)return setNotice('Elige una contraseña diferente.');
    setBusy(true);try{await aegis.changePassword(current,next);setCurrent('');setNext('');setAgain('');setOpen(false);setNotice('Contraseña actualizada y otras sesiones cerradas.');}
    catch(e){setNotice(message(e));}finally{setBusy(false);}
  }
  return <GlassCard style={{gap:12}}><Text style={styles.sectionTitle}>Contraseña</Text><Text style={styles.muted}>Cámbiala si sospechas que alguien conoce tus credenciales.</Text>
    {notice?<Text style={styles.muted}>{notice}</Text>:null}
    {open?<View style={{gap:12}}><Field label="CONTRASEÑA ACTUAL" value={current} onChangeText={setCurrent} secureTextEntry/>
      <Field label="NUEVA CONTRASEÑA" value={next} onChangeText={setNext} secureTextEntry/>
      <Field label="REPETIR NUEVA CONTRASEÑA" value={again} onChangeText={setAgain} secureTextEntry/>
      <Button label="Actualizar contraseña" busy={busy} onPress={submit}/>
      <Button label="Cancelar" secondary onPress={()=>{setOpen(false);setCurrent('');setNext('');setAgain('');}}/></View>:
      <Button label="Cambiar contraseña" secondary onPress={()=>setOpen(true)}/>}</GlassCard>;
}
