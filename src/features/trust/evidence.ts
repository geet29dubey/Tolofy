import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { getSupabase } from '@/api/supabase';
import { newId } from '@/db/ids';

/**
 * Picks a photo (weighbridge ticket, material), shrinks it to ≤ ~200 KB and uploads it to the
 * private 'verification-docs' bucket under the business's folder. Returns the storage path,
 * which is only ever read back through short-lived signed URLs.
 * Without a backend (development) it returns the local file URI.
 */
export async function pickAndUploadEvidence(useCamera: boolean): Promise<string | null> {
  return pickAndUploadPhoto(useCamera, 'evidence');
}

/** Same as above for a given folder: 'evidence' (disputes) or 'id-proof' (ID checked by Tolofy staff). */
export async function pickAndUploadPhoto(useCamera: boolean, folder: 'evidence' | 'id-proof'): Promise<string | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: false };
  if (useCamera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const res = useCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return null;

  const ref = await ImageManipulator.manipulate(res.assets[0].uri).resize({ width: 1280 }).renderAsync();
  const small = await ref.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });

  const sb = getSupabase();
  if (!sb) return small.uri;
  const { data: m } = await sb.from('memberships').select('org_id').limit(1).single();
  if (!m) throw new Error('no organisation');
  const path = `${m.org_id as string}/${folder}/${newId()}.jpg`;
  const body = Platform.OS === 'web' ? await (await fetch(small.uri)).blob() : await new File(small.uri).bytes();
  const { error } = await sb.storage.from('verification-docs').upload(path, body, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

/** Short-lived link to view a private evidence photo. */
export async function evidenceUrl(path: string): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return path.startsWith('file:') || path.startsWith('blob:') || path.startsWith('data:') ? path : null;
  const { data } = await sb.storage.from('verification-docs').createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
