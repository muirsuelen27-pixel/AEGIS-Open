import * as Linking from 'expo-linking';
import React, {useEffect, useState} from 'react';
import {Platform, Pressable, ScrollView, Text, View} from 'react-native';
import {router} from 'expo-router';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAegis, message} from '../state/AegisContext';
import {biometricAvailable} from '../services/vault';
import {Button, Field, GlassCard, Logo, Pill, styles} from '../ui/Atoms';
import {C} from '../ui/theme';
import {trainingEnabled} from '../edition';

export default function Welcome() {
  const aegis = useAegis(); const insets = useSafeAreaInsets();
  const [form, setForm] = useState(false); const [url, setUrl] = useState(''); const [username, setUsername] = useState(''); const [password, setPassword] = useState('');
  const [biometric, setBiometric] = useState(false); const [canBiometric, setCanBiometric] = useState(false); const [localError, setLocalError] = useState('');
  useEffect(() => {biometricAvailable().then(setCanBiometric).catch(()=>{});}, []);
  useEffect(() => {if (aegis.mode !== 'welcome') router.replace('/(tabs)/home');}, [aegis.mode]);
  async function openPage(url: string) {
    try { await Linking.openURL(url); }
    catch { setLocalError('No se pudo abrir el navegador.'); }
  }
  async function login() {try {setLocalError(''); await aegis.login(url, username, password, biometric); setPassword('');} catch (e) {setLocalError(message(e));}}
  async function restore() {try {setLocalError(''); await aegis.restore();} catch (e) {setLocalError(message(e));}}
  return <View style={styles.root}><LinearGradient colors={['#113354',C.bg,C.bg]} style={{position:'absolute',top:0,bottom:0,left:0,right:0}} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{minHeight:'100%',paddingTop:insets.top+58,paddingBottom:insets.bottom+30,paddingHorizontal:25,justifyContent:'space-between',gap:35,maxWidth:600,width:'100%',alignSelf:'center'}}>
      <View style={{gap:22}}><Logo size={74}/><View><Text style={{color:C.cyan,fontSize:12,letterSpacing:3,fontWeight:'800'}}>OBSERVABILIDAD DE SEGURIDAD</Text><Text style={{color:C.text,fontSize:54,fontWeight:'800',letterSpacing:-3,marginTop:9}}>AEGIS</Text><Text style={{color:C.muted,fontSize:17,lineHeight:25,marginTop:4}}>Visibilidad clara. Decisiones humanas.</Text></View></View>
      <GlassCard style={{gap:16}}><Pill label="ACCESO PRIVADO" />
        <Text style={{color:C.text,fontSize:22,fontWeight:'700'}}>Tu centro de seguridad, ahora contigo.</Text>
        <Text style={styles.muted}>Conecta con el servidor HTTPS de tu empresa para consultar alertas, evidencia y servidores autorizados.</Text>
        {form && <View style={{gap:14,marginTop:6}}><Field label="DIRECCIÓN HTTPS DEL SERVIDOR" value={url} onChangeText={setUrl} placeholder="https://aegis.ejemplo.local:8443" />
          <Field label="USUARIO" value={username} onChangeText={setUsername} placeholder="tu usuario" />
          <Field label="CONTRASEÑA" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••••••" />
          {canBiometric && <Pressable onPress={()=>setBiometric(!biometric)} accessibilityRole="switch" accessibilityState={{checked:biometric}}><Text style={{color:C.cyan}}>{biometric?'✓':'○'} Guardar sesión con Face ID o huella</Text></Pressable>}
          <Button label="Iniciar sesión" busy={aegis.loading} onPress={login} /></View>}
        {localError ? <Text style={styles.error}>{localError}</Text> : null}
        {!form && <>
          <Button label="Iniciar sesión en Cloud" onPress={()=>openPage('https://aegis-sentinel-api.mathias-arayamuir.workers.dev/')} />
          <Button label="Crear cuenta Cloud" secondary onPress={()=>openPage('https://aegis-sentinel-api.mathias-arayamuir.workers.dev/register')} />
          <Text style={{color:C.muted,lineHeight:20}}>Cloud abre el navegador y usa la misma cuenta que la web. Para tus servidores, usá el acceso local.</Text>
          <Button label="Conectar al servidor local" secondary onPress={()=>setForm(true)} />
          <Button label="Descargas y versiones" secondary onPress={()=>openPage('https://github.com/muirsuelen27-pixel/AEGIS-Downloads/releases')} />
        </>}
        {form && <Button label="Volver" secondary onPress={()=>{setPassword('');setLocalError('');setForm(false);}} />}
        {aegis.savedSession && Platform.OS !== 'web' && <Button label="Desbloquear sesión guardada" secondary busy={aegis.loading} onPress={restore} />}
        {trainingEnabled && <Button label="Explorar demo privada" secondary onPress={aegis.enterDemo} />}
      </GlassCard>
      <Text style={{color:C.muted,fontSize:11,lineHeight:17}}>AEGIS MOBILE 1.2.0 · Acceso de solo lectura a servidores. La conexión real requiere un backend HTTPS con la API móvil habilitada y un certificado confiable.</Text>
    </ScrollView>
  </View>;
}
