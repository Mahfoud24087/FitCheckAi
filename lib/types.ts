export type GarmentSlotId = "A" | "B" | "C" | "D";

export type GarmentSourceType = "local" | "url";

export type TryOnMode = "compare" | "layer";

export type OccasionType = "everyday" | "interview" | "wedding" | "trip";

export type PhotoCaptureMode = "single" | "multi360";

export type PersonAngle = "front" | "side" | "back";

export interface AngleTryOnResult {
  angle: PersonAngle;
  label: string;
  resultUrl: string;
  processingMs: number;
}

export interface ShopperPhoto {
  previewUrl: string;
  imageId: string;
  expiresAt: string;
  filename: string;
}

export interface GarmentSlot {
  slotId: GarmentSlotId;
  sourceType: GarmentSourceType;
  /** "Local Machine" or hostname like "x-shop.com" */
  sourceLabel: string;
  previewUrl: string;
  imageId?: string;
  externalUrl?: string;
  originalUrl?: string;
  productTitle?: string;
  productPrice?: string;
  colorSwatches?: string[];
  baseGarmentHex?: string;
  originalPreviewUrl?: string;
  selectedColor?: string;
}

export interface TryOnSlotResult {
  slotId: GarmentSlotId;
  resultUrl: string;
  sourceType: GarmentSourceType;
  sourceLabel: string;
  originalUrl?: string;
  processingMs: number;
  layerLabel?: string;
  angleResults?: AngleTryOnResult[];
}

export interface SavedTestSession {
  id: string;
  createdAt: string;
  personPreviewUrl: string;
  results: TryOnSlotResult[];
  winnerSlotId?: GarmentSlotId;
  creditsUsed: number;
  mode?: TryOnMode;
  occasion?: OccasionType;
}

export interface SavedGarment {
  id: string;
  sourceType: GarmentSourceType;
  sourceLabel: string;
  previewUrl: string;
  externalUrl?: string;
  originalUrl?: string;
  productTitle?: string;
}
