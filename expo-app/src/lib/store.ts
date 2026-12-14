import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const PREFIX = 'mhz:';

export async function getLocal<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setLocal<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full or unavailable – ignore
  }
}

export async function removeLocal(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const refNo = (prefix: string) => `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;

/**
 * Best-effort write of an app record to a Supabase table.
 * Tables are defined in supabase_app_features.sql; if a table does not exist yet
 * the record still lives on the device and the call fails silently.
 */
export async function pushRemote(table: string, memberKey: string, record: { id: string } & Record<string, unknown>) {
  try {
    await supabase.from(table).upsert({ id: record.id, member_key: memberKey, payload: record, updated_at: new Date().toISOString() });
  } catch {
    // offline or table missing
  }
}

/** Reads records written by pushRemote (and updated by staff in the admin panel). Returns null when unavailable. */
export async function pullRemote<T extends { id: string }>(table: string, memberKey: string): Promise<T[] | null> {
  try {
    const { data, error } = await supabase.from(table).select('id, payload').eq('member_key', memberKey);
    if (error || !data) return null;
    return data.map((r: { payload: T }) => r.payload);
  } catch {
    return null;
  }
}

/** Merge remote copies over local copies by id (remote wins, since staff may have updated status). */
export function mergeById<T extends { id: string }>(local: T[], remote: T[] | null): T[] {
  if (!remote) return local;
  const map = new Map(local.map((x) => [x.id, x]));
  remote.forEach((r) => map.set(r.id, r));
  return Array.from(map.values());
}
