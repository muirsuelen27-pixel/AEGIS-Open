import React, {useState} from 'react';
import {Text} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {useAegis, message} from '../state/AegisContext';
import {Button, GlassCard, styles} from './Atoms';
import {C} from './theme';

export function ImportEvents() {
  const {mode, importEvents} = useAegis();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  if (mode !== 'live') return null;
  async function pick() {
    setNotice('');
    try {
      const result = await DocumentPicker.getDocumentAsync({type: 'application/json', copyToCacheDirectory: true});
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      let content: string;
      try {
        if (file.size > 2 * 1024 * 1024) throw Error('El archivo supera el límite de 2 MB.');
        setBusy(true);
        content = await file.text();
      } finally { if (file.exists) file.delete(); }
      const events: unknown = JSON.parse(content);
      if (!Array.isArray(events) || events.length > 5000) throw Error('El archivo debe ser una lista JSON de hasta 5000 eventos.');
      await importEvents(events, asset.name);
      setNotice(`Análisis completado: ${events.length} eventos recibidos.`);
    } catch (error) {setNotice(message(error));}
    finally {setBusy(false);}
  }
  return <GlassCard style={{gap:12}}>
    <Text style={styles.sectionTitle}>Analizar archivo JSON</Text>
    <Text style={styles.muted}>Selecciona un archivo local. Se enviará exclusivamente a tu backend AEGIS configurado, mediante HTTPS.</Text>
    <Button label="Seleccionar archivo" busy={busy} onPress={pick}/>
    {!!notice && <Text style={{color:C.cyan}}>{notice}</Text>}
  </GlassCard>;
}
