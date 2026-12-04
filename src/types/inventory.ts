import type { CardHoloMaskMode, CardVariant, HoloShaderId } from "./card";

/**
 * Single owned (cardId, holoShader, holoMask, variant) stack in a player's inventory.
 */
export interface InventoryCardEntry {
  cardId: string;
  holoShader: HoloShaderId;
  holoMask: CardHoloMaskMode;
  variant: CardVariant;
  quantity: number;
  firstAcquiredAt: string;
  updatedAt: string;
}

/**
 * Aggregate collection counts for quick summary display.
 */
export interface InventorySummary {
  totalCards: number;
  uniqueCards: number;
  totalHoloCards: number;
  totalFullArtCards: number;
  uniqueFinishes: number;
}

export interface InventoryResponse {
  entries: InventoryCardEntry[];
  summary: InventorySummary;
}
