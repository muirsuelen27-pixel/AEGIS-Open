import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import type { Session } from '../models';
import { validateSession } from './validation';

const SESSION_KEY = 'aegis.mobile.session.v1';
const PRESENT_KEY = 'aegis.mobile.session.present';
const BIOMETRIC_KEY = 'aegis.mobile.session.biometric';
export async function biometricAvailable(): Promise<boolean> {
    return Platform.OS !== 'web' && await LocalAuthentication.hasHardwareAsync() && await LocalAuthentication.isEnrolledAsync();
}
export async function saveSession(session: Session, biometric: boolean): Promise<void> {
    if (Platform.OS === 'web') throw Error('Las sesiones reales solo se guardan en iOS o Android.');
    validateSession(session);
    if (biometric && !await biometricAvailable()) throw Error('Configura Face ID o una huella antes de activar la biometría.');
    await SecureStore.deleteItemAsync(SESSION_KEY);
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        requireAuthentication: biometric,
        authenticationPrompt: 'Desbloquear AEGIS',
    });
    await SecureStore.setItemAsync(BIOMETRIC_KEY, biometric ? '1' : '0');
    await SecureStore.setItemAsync(PRESENT_KEY, '1');
}
export async function readSession(): Promise<Session | null> {
    if (Platform.OS === 'web') return null;
    const biometric = await SecureStore.getItemAsync(BIOMETRIC_KEY) === '1';
    const value = await SecureStore.getItemAsync(SESSION_KEY, {requireAuthentication: biometric, authenticationPrompt: 'Desbloquear AEGIS'});
    if (!value) return null;
    return validateSession(JSON.parse(value));
}
export async function hasSavedSession(): Promise<boolean> {
    return Platform.OS !== 'web' && await SecureStore.getItemAsync(PRESENT_KEY) === '1';
}
export async function clearSession(): Promise<void> {
    if (Platform.OS === 'web') return;
    await Promise.all([SESSION_KEY, PRESENT_KEY, BIOMETRIC_KEY].map(key => SecureStore.deleteItemAsync(key)));
}
export async function replaceSession(session: Session): Promise<void> {
    const biometric = await SecureStore.getItemAsync(BIOMETRIC_KEY) === '1';
    await saveSession(session, biometric);
}
