import React from 'react';
import {ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type ViewProps} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {GlassView, isLiquidGlassAvailable, isGlassEffectAPIAvailable} from 'expo-glass-effect';
import Svg, {Circle, Path} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAegis} from '../state/AegisContext';
import {C} from './theme';

const nativeGlass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
export function Logo({size = 48}: {size?: number}) {
  return <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="AEGIS">
    <Circle cx="32" cy="32" r="29" fill="#12283B" stroke={C.cyan} strokeWidth="1.5" />
    <Path d="M32 10 51 18v13c0 13-8 22-19 27C21 53 13 44 13 31V18L32 10Z" fill="#0B1525" stroke={C.cyan} strokeWidth="2" />
    <Path d="m23 42 9-24 9 24m-15-7h12" fill="none" stroke={C.text} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
export function GlassCard({children, style}: ViewProps) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  return nativeGlass ? <GlassView glassEffectStyle="regular" style={[styles.glass, style]}>{children}</GlassView> : content;
}
export function Button({label, onPress, secondary, disabled, busy}: {label: string; onPress: () => void; secondary?: boolean; disabled?: boolean; busy?: boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress} style={({pressed}) => [styles.button, secondary && styles.buttonSecondary, (disabled || busy) && {opacity: .45}, pressed && {opacity: .72}]}>
    {busy ? <ActivityIndicator color={C.bg} /> : <Text style={[styles.buttonText, secondary && {color: C.text}]}>{label}</Text>}
  </Pressable>;
}
export function Field({label, value, onChangeText, secureTextEntry, placeholder, autoCapitalize = 'none'}: {label: string; value: string; onChangeText: (v:string)=>void; secureTextEntry?: boolean; placeholder?: string; autoCapitalize?: 'none'|'sentences'|'words'|'characters'}) {
  return <View style={{gap: 8}}><Text style={styles.fieldLabel}>{label}</Text><TextInput
    style={styles.input} value={value} onChangeText={onChangeText} secureTextEntry={secureTextEntry}
    placeholder={placeholder} placeholderTextColor="#70849D" autoCapitalize={autoCapitalize}
    autoCorrect={false} selectionColor={C.cyan} /></View>;
}
export function Pill({label, color = C.cyan}: {label:string; color?:string}) {return <View style={[styles.pill, {borderColor: color+'66'}]}><View style={[styles.dot, {backgroundColor:color}]} /><Text style={[styles.pillText, {color}]}>{label}</Text></View>;}
export function Screen({title, eyebrow, children, refresh}: {title:string; eyebrow?:string; children:React.ReactNode; refresh?:boolean}) {
  const insets = useSafeAreaInsets(); const aegis = useAegis();
  return <View style={styles.root}><LinearGradient colors={['#10223A', C.bg, C.bg]} style={StyleSheet.absoluteFill} />
    <View style={styles.orb} pointerEvents="none" />
    <ScrollView style={{flex:1}} contentContainerStyle={{paddingTop: Math.max(20, insets.top + 12), paddingBottom: 36, paddingHorizontal: 20, gap: 18, width: '100%', maxWidth: 780, alignSelf: 'center'}}
      refreshControl={refresh && Platform.OS === 'ios' ? <RequireRefresh refreshing={aegis.loading} onRefresh={aegis.refresh} /> : undefined}>
      <View style={styles.header}><View style={{flex: 1}}><Text style={styles.eyebrow}>{eyebrow || 'AEGIS / MOBILE'}</Text><Text style={styles.title}>{title}</Text></View><Logo size={38}/></View>
      {refresh && Platform.OS !== 'ios' && <Pressable accessibilityRole="button" onPress={aegis.refresh} disabled={aegis.loading}><Text style={{color:C.cyan,fontWeight:'700'}}>{aegis.loading?'Actualizando…':'Actualizar datos'}</Text></Pressable>}
      {(aegis.mode === 'demo' || aegis.session?.demo_mode) && <Pill label="DEMO PRIVADA · DATOS FICTICIOS" color={C.amber} />}
      {aegis.error && <Text style={styles.error}>{aegis.error}</Text>}
      {children}
    </ScrollView>
  </View>;
}
function RequireRefresh({refreshing, onRefresh}: {refreshing:boolean; onRefresh:()=>void}) {
  return <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.cyan}/>;
}
export function Section({title, right}: {title:string; right?:string}) {return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{right && <Text style={styles.muted}>{right}</Text>}</View>;}
export function Empty({title, detail}: {title:string; detail?:string}) {return <GlassCard style={{padding:24, gap:8}}><Text style={styles.sectionTitle}>{title}</Text>{detail && <Text style={styles.muted}>{detail}</Text>}</GlassCard>;}
export function Item({title, subtitle, side, onPress, color}: {title:string; subtitle?:string; side?:string; onPress?:()=>void; color?:string}) {return <Pressable onPress={onPress} disabled={!onPress} style={({pressed}) => [styles.item, pressed && {backgroundColor:C.panel2}]}><View style={[styles.itemMark,{backgroundColor: color || C.blue}]} /><View style={{flex:1,gap:3}}><Text style={styles.itemTitle}>{title}</Text>{subtitle && <Text style={styles.muted} numberOfLines={2}>{subtitle}</Text>}</View>{side && <Text style={styles.side}>{side}</Text>}</Pressable>;}
export const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:C.bg},orb:{position:'absolute',width:250,height:250,borderRadius:125,backgroundColor:'#164A6B44',top:-130,right:-75},
  header:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:3},eyebrow:{color:C.cyan,fontSize:11,fontWeight:'700',letterSpacing:2},title:{color:C.text,fontSize:33,fontWeight:'700',letterSpacing:-1.3,marginTop:6},
  card:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:24,padding:20},glass:{borderRadius:24,padding:20,overflow:'hidden',backgroundColor:'#12243A55'},
  button:{minHeight:52,borderRadius:16,backgroundColor:C.cyan,alignItems:'center',justifyContent:'center',paddingHorizontal:16},buttonSecondary:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},buttonText:{color:C.bg,fontWeight:'800',fontSize:15},
  fieldLabel:{color:C.muted,fontSize:12,fontWeight:'700',letterSpacing:.4},input:{color:C.text,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:14,paddingHorizontal:16,minHeight:52,fontSize:16},
  pill:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:7,borderWidth:1,borderRadius:99,paddingHorizontal:11,paddingVertical:6,backgroundColor:'#102033'},dot:{width:6,height:6,borderRadius:3},pillText:{fontSize:10,fontWeight:'800',letterSpacing:.7},
  section:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',marginTop:4},sectionTitle:{color:C.text,fontSize:18,fontWeight:'700'},muted:{color:C.muted,fontSize:13,lineHeight:19},error:{color:C.red,backgroundColor:'#4A192388',borderRadius:12,padding:12,fontSize:13},
  item:{flexDirection:'row',alignItems:'center',gap:12,padding:14,borderRadius:17,backgroundColor:C.panel,borderWidth:1,borderColor:C.line,marginBottom:8},itemMark:{width:4,height:30,borderRadius:3},itemTitle:{color:C.text,fontSize:15,fontWeight:'600'},side:{color:C.cyan,fontSize:12,fontWeight:'700',maxWidth:95,textAlign:'right'},
});
