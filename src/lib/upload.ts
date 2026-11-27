import * as ImagePicker from 'expo-image-picker';
import { requestData } from './http';
import type { WPMedia } from './types';

export interface PickedPhoto {
  uri: string;
  name: string;
  type: string;
}

function toPhoto(asset: ImagePicker.ImagePickerAsset): PickedPhoto {
  const fileName = asset.uri.split('/').pop() ?? `photo-${Date.now()}.jpg`;
  const extension = fileName.split('.').pop()?.toLowerCase();
  const type = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
  return { uri: asset.uri, name: fileName, type };
}

export async function pickPhotos(): Promise<PickedPhoto[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 0.8,
    selectionLimit: 6,
  });
  return result.canceled ? [] : result.assets.map(toPhoto);
}

export async function takePhoto(): Promise<PickedPhoto | null> {
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });
  return result.canceled ? null : toPhoto(result.assets[0]);
}

/** Uploads to the WordPress media library using the app's bearer token. */
export async function uploadPhoto(photo: PickedPhoto): Promise<WPMedia> {
  const form = new FormData();
  form.append('file', {
    uri: photo.uri,
    name: photo.name,
    type: photo.type,
  } as unknown as Blob);

  return requestData<WPMedia>({
    path: '/wp/v2/media',
    method: 'POST',
    auth: true,
    body: form,
    timeoutMs: 60000,
  });
}
