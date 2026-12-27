import {
  pickPhoto,
  randomFileName,
  removePhoto,
  signedPhotoUrl,
  uploadPhoto,
  type PickedPhoto,
} from '@/lib/photos';

/**
 * Receipt photos (research R7): shrunk to at most 1280 px JPEG 0.6 and stored privately under
 * receipts/{apartment_id}/{block_id}/{file}.jpg. Only members of the block can read them.
 */

export type { PickedPhoto };
export const RECEIPTS_BUCKET = 'receipts';

export const pickReceipt = pickPhoto;

export function receiptPath(apartmentId: string, blockId: string, now = Date.now()): string {
  return `${apartmentId}/${blockId}/${randomFileName(now)}.jpg`;
}

/** Shrinks and uploads the photo; returns its storage path for the expense row. */
export function uploadReceipt(
  photo: PickedPhoto,
  apartmentId: string,
  blockId: string,
): Promise<string> {
  return uploadPhoto(RECEIPTS_BUCKET, photo, () => receiptPath(apartmentId, blockId));
}

export function receiptUrl(path: string): Promise<string> {
  return signedPhotoUrl(RECEIPTS_BUCKET, path);
}

export function removeReceipt(path: string | null | undefined): Promise<void> {
  return removePhoto(RECEIPTS_BUCKET, path);
}
