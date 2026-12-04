import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import {
  CARD_FRAME_INNER_RECT,
  CARD_TEXTURE_HEIGHT,
  CARD_TEXTURE_WIDTH,
  DEFAULT_STANDARD_ART_ALIGN_Y,
  RULES_BOX_RECT,
  STANDARD_ART_RECT,
} from "../../shaders/cardLayout";
import type { BaseCollectibleCard, CardVariant } from "../../types/card";
import type { CardRendererAdapter } from "../types/cardRenderer";

export {
  CARD_FRAME_INNER_RECT,
  CARD_TEXTURE_HEIGHT,
  CARD_TEXTURE_WIDTH,
  DEFAULT_STANDARD_ART_ALIGN_Y,
  RULES_BOX_RECT,
  STANDARD_ART_RECT,
};

// Caches prevent re-loading images or re-rasterizing identical card/variant combinations
const imageElementCache = new Map<string, Promise<HTMLImageElement>>();
const cardTextureCache = new Map<string, Promise<THREE.CanvasTexture>>();

// Stable per-adapter cache key fallback when CardRendererAdapter.id is omitted
const adapterIds = new WeakMap<object, number>();
let nextAdapterId = 1;

/**
 * Returns a stable cache namespace identifier for a CardRendererAdapter instance.
 */
export function getCardRendererCacheId<TCard extends BaseCollectibleCard>(
  cardRenderer: CardRendererAdapter<TCard>,
): string {
  if (cardRenderer.id) {
    return cardRenderer.id;
  }
  let assigned = adapterIds.get(cardRenderer);
  if (assigned === undefined) {
    assigned = nextAdapterId++;
    adapterIds.set(cardRenderer, assigned);
  }
  return `renderer-${assigned}`;
}

/**
 * Loads an image URL into a decoded HTMLImageElement (cached by URL).
 */
function loadImageElement(url: string): Promise<HTMLImageElement> {
  const cached = imageElementCache.get(url);
  if (cached) {
    return cached;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode();
        }
      } catch {
        // Proceed with the loaded image even if decode() is unsupported
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load card artwork: ${url}`));
    img.src = url;
  });

  imageElementCache.set(url, promise);
  return promise;
}

/**
 * Draws an image into a rounded-rectangle region using CSS object-fit: cover math,
 * with configurable object-position alignment (0 = start, 0.5 = center, 1 = end).
 */
function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  alignX = 0.5,
  alignY = 0.5,
): void {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = width / height;

  let drawW = width;
  let drawH = height;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > targetRatio) {
    drawW = height * imgRatio;
    offsetX = x - (drawW - width) * alignX;
  } else {
    drawH = width / imgRatio;
    offsetY = y - (drawH - height) * alignY;
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

/**
 * Rasterizes the pure HTML+CSS card face (without large embedded images)
 * via a data-URI SVG <foreignObject> into a decoded HTMLImageElement.
 */
async function renderHtmlOverlayImage<TCard extends BaseCollectibleCard>(
  card: TCard,
  variant: CardVariant,
  cardRenderer: CardRendererAdapter<TCard>,
): Promise<HTMLImageElement> {
  const faceNode = cardRenderer.renderCardFace({ card, variant });
  const htmlMarkup = renderToStaticMarkup(
    React.createElement(React.Fragment, null, faceNode),
  );

  // Escape XML-sensitive characters inside the embedded CSS stylesheet
  const xmlSafeCss = cardRenderer.cardFaceCss
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const svgMarkup = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_TEXTURE_WIDTH}" height="${CARD_TEXTURE_HEIGHT}" viewBox="0 0 ${CARD_TEXTURE_WIDTH} ${CARD_TEXTURE_HEIGHT}">`,
    `<defs><style type="text/css">${xmlSafeCss}</style></defs>`,
    `<foreignObject x="0" y="0" width="${CARD_TEXTURE_WIDTH}" height="${CARD_TEXTURE_HEIGHT}">`,
    `<div xmlns="http://www.w3.org/1999/xhtml">${htmlMarkup}</div>`,
    `</foreignObject>`,
    `</svg>`,
  ].join("");

  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode();
        }
      } catch {
        // Proceed even if decode() throws on SVG data URIs
      }
      resolve(img);
    };
    img.onerror = () =>
      reject(new Error("Failed to rasterize CardFace HTML/CSS SVG"));
    img.src = dataUri;
  });
}

/**
 * Produces a crisp 750x1050 Three.js CanvasTexture by combining:
 * 1. The hardware-decoded card artwork image
 * 2. The HTML+CSS card face layout rasterized via SVG <foreignObject>
 *
 * Separating the large raster artwork from the lightweight SVG <foreignObject>
 * avoids browser/WebKit blank-paint bugs while keeping 100% of card layout in HTML+CSS.
 */
export function renderCardFaceTexture<TCard extends BaseCollectibleCard>(
  card: TCard,
  variant: CardVariant,
  maxAnisotropy: number,
  cardRenderer: CardRendererAdapter<TCard>,
): Promise<THREE.CanvasTexture> {
  const standardArtRect =
    cardRenderer.layoutRects?.standardArtRect ?? STANDARD_ART_RECT;
  const defaultAlignY =
    cardRenderer.layoutRects?.defaultStandardArtAlignY ??
    DEFAULT_STANDARD_ART_ALIGN_Y;
  const artAlignY = card.artAlignY ?? defaultAlignY;
  const rendererKey = getCardRendererCacheId(cardRenderer);
  const cacheKey = `${rendererKey}::${card.id}::${variant}::${artAlignY}`;
  const existing = cardTextureCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const [artworkImg, htmlOverlayImg] = await Promise.all([
      loadImageElement(card.image),
      renderHtmlOverlayImage(card, variant, cardRenderer),
    ]);

    const canvas = document.createElement("canvas");
    canvas.width = CARD_TEXTURE_WIDTH;
    canvas.height = CARD_TEXTURE_HEIGHT;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(
        "Could not acquire 2D canvas context for card rasterization",
      );
    }

    if (variant === "full-art") {
      // Full Art: paint artwork full-bleed first, then layer the HTML+CSS scrim & typography on top
      drawCoverImage(
        ctx,
        artworkImg,
        0,
        0,
        CARD_TEXTURE_WIDTH,
        CARD_TEXTURE_HEIGHT,
        34,
      );
      ctx.drawImage(
        htmlOverlayImg,
        0,
        0,
        CARD_TEXTURE_WIDTH,
        CARD_TEXTURE_HEIGHT,
      );
    } else {
      // Standard: paint the HTML+CSS card frame & rules box first, then composite artwork into the 2/3 window
      ctx.drawImage(
        htmlOverlayImg,
        0,
        0,
        CARD_TEXTURE_WIDTH,
        CARD_TEXTURE_HEIGHT,
      );
      drawCoverImage(
        ctx,
        artworkImg,
        standardArtRect.x,
        standardArtRect.y,
        standardArtRect.width,
        standardArtRect.height,
        standardArtRect.radius,
        0.5,
        artAlignY,
      );
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(maxAnisotropy, 16);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;

    return texture;
  })();

  cardTextureCache.set(cacheKey, promise);
  return promise;
}
