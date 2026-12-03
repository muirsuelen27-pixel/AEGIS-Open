import React from 'react';
import {Redirect, router, Slot, usePathname} from 'expo-router';
import {Platform, Pressable, Text, View} from 'react-native';
import {GlassView, isLiquidGlassAvailable, isGlassEffectAPIAvailable} from 'expo-glass-effect';
import Svg, {Path} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAegis} from '../../state/AegisContext';
import {C} from '../../ui/theme';

const routes = [
  {name:'home',label:'Inicio',path:'/(tabs)/home'},
  {name:'alerts',label:'Alertas',path:'/(tabs)/alerts'},
  {name:'servers',label:'Servidores',path:'/(tabs)/servers'},
  {name:'events',label:'Eventos',path:'/(tabs)/events'},
  {name:'more',label:'Más',path:'/(tabs)/more'},
] as const;

export default function TabsLayout() {
  const {mode} = useAegis();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  if (mode === 'welcome') return <Redirect href="/" />;
  const items = routes.map(item => {
    const selected = pathname === `/${item.name}`;
    const color = selected ? C.cyan : C.muted;
    return <Pressable key={item.name} accessibilityRole="tab" accessibilityState={{selected}}
      onPress={() => router.replace(item.path)}
      style={{flex:1,minHeight:53,alignItems:'center',justifyContent:'center',gap:4}}>
      <TabIcon kind={item.name} color={color}/>
      <Text style={{color,fontSize:10,fontWeight:selected?'700':'500'}}>{item.label}</Text>
    </Pressable>;
  });
  const glass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  return <View style={{flex:1,backgroundColor:C.bg}}>
    <View style={{flex:1}}><Slot /></View>
    {glass ? <GlassView glassEffectStyle="regular" style={{flexDirection:'row',marginHorizontal:12,marginBottom:Math.max(insets.bottom,8),borderRadius:24,overflow:'hidden'}}>{items}</GlassView>
      : <View style={{flexDirection:'row',backgroundColor:C.panel,borderTopWidth:1,borderColor:C.line,paddingBottom:Math.max(insets.bottom,Platform.OS==='android'?20:8),paddingTop:5}}>{items}</View>}
  </View>;
}

const paths = {
  home:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  alerts:'M12 2a6 6 0 0 0-6 6v4l-2 3v2h16v-2l-2-3V8a6 6 0 0 0-6-6zM10 20a2 2 0 0 0 4 0',
  servers:'M4 3h16v7H4zm0 11h16v7H4zM7 7h2m-2 11h2',
  events:'M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1',
  more:'M5 12h.01M12 12h.01M19 12h.01',
};
function TabIcon({kind,color}:{kind:keyof typeof paths;color:string}) {
  return <Svg width={22} height={22} viewBox="0 0 24 24"><Path d={paths[kind]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}
