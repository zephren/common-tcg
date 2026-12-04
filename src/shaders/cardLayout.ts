/**
 * Pixel-space rounded rectangle inside the 750x1050 card texture canvas.
 */
export interface CardLayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/**
 * Pixel-space layout regions inside the 750x1050 card texture used for
 * Standard art compositing and shader masking.
 */
export interface CardLayoutRects {
  standardArtRect: CardLayoutRect;
  frameInnerRect: CardLayoutRect;
  rulesBoxRect: CardLayoutRect;
  defaultStandardArtAlignY: number;
}

export const CARD_TEXTURE_WIDTH = 750;
export const CARD_TEXTURE_HEIGHT = 1050;

// Exact pixel bounds inside the default 750x1050 CardFace layout
export const STANDARD_ART_RECT: CardLayoutRect = {
  x: 46,
  y: 134,
  width: 658,
  height: 502,
  radius: 10,
};

// Default vertical object-position alignment (0 = top, 0.5 = center, 1 = bottom)
// for Standard art window crops when a card does not specify `artAlignY`.
export const DEFAULT_STANDARD_ART_ALIGN_Y = 0.25;

// Inner edge of the outer card frame (26px face padding + 2px frame border)
export const CARD_FRAME_INNER_RECT: CardLayoutRect = {
  x: 28,
  y: 28,
  width: 694,
  height: 994,
  radius: 18,
};

// Outer bounds of the bottom rules region
export const RULES_BOX_RECT: CardLayoutRect = {
  x: 44,
  y: 710,
  width: 662,
  height: 248,
  radius: 12,
};

export const DEFAULT_CARD_LAYOUT_RECTS: CardLayoutRects = {
  standardArtRect: STANDARD_ART_RECT,
  frameInnerRect: CARD_FRAME_INNER_RECT,
  rulesBoxRect: RULES_BOX_RECT,
  defaultStandardArtAlignY: DEFAULT_STANDARD_ART_ALIGN_Y,
};
