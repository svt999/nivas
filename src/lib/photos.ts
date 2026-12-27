import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

/**
 * Shared photo helpers (receipts, payment QR codes, payment screenshots). Photos are shrunk on
 * the device before upload (Principle: free 1 GB storage) and stored in private buckets.
 */

export type PickedPhoto = { uri: string; width: number; height: number };

export async function pickPhoto(source: 'camera' | 'library'): Promise<PickedPhoto | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}

export type ShrinkOptions = {
  /** Long edge limit in pixels. */
  maxEdge?: number;
  /** Keep PNG (sharp QR codes) instead of re-encoding as JPEG. */
  keepPng?: boolean;
};

export type ShrunkPhoto = { uri: string; ext: 'jpg' | 'png'; contentType: string };

export async function shrinkPhoto(
  photo: PickedPhoto,
  { maxEdge = 1280, keepPng = false }: ShrinkOptions = {},
): Promise<ShrunkPhoto> {
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > maxEdge) {
    context.resize(photo.width >= photo.height ? { width: maxEdge } : { height: maxEdge });
  }
  const image = await context.renderAsync();
  if (keepPng) {
    const saved = await image.saveAsync({ format: SaveFormat.PNG });
    return { uri: saved.uri, ext: 'png', contentType: 'image/png' };
  }
  const saved = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG });
  return { uri: saved.uri, ext: 'jpg', contentType: 'image/jpeg' };
}

export function randomFileName(now = Date.now()): string {
  return `${now}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Shrinks and uploads; `makePath` receives the file extension and returns the object name. */
export async function uploadPhoto(
  bucket: string,
  photo: PickedPhoto,
  makePath: (ext: 'jpg' | 'png') => string,
  options?: ShrinkOptions,
): Promise<string> {
  const shrunk = await shrinkPhoto(photo, options);
  const body = await (await fetch(shrunk.uri)).arrayBuffer();
  const path = makePath(shrunk.ext);
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, body, { contentType: shrunk.contentType, upsert: false });
  if (error) throw error;
  return path;
}

export async function signedPhotoUrl(bucket: string, path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

/** Best effort: a leftover file only costs storage, so failures here are ignored. */
export async function removePhoto(bucket: string, path: string | null | undefined): Promise<void> {
  if (!path) return;
  await supabase.storage.from(bucket).remove([path]);
}
