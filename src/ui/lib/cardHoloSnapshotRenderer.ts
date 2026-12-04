import * as THREE from "three";
import {
  HOLO_SHADERS,
  createHoloLayoutUniforms,
  getHoloMaskUniformValue,
} from "../../shaders";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../types/card";
import type { CardRendererAdapter } from "../types/cardRenderer";
import { normalizeMaskForVariant } from "../types/cardViewer";
import {
  getCardRendererCacheId,
  renderCardFaceTexture,
} from "./cardTextureRenderer";

// 2/3 of the native 750x1050 CardFace resolution: crisp on Retina 2D grids & modals
const SNAPSHOT_WIDTH = 500;
const SNAPSHOT_HEIGHT = 700;

// Consistent flattering studio pose so glare bands, fresnel, etching, and starfields read clearly
const STATIC_TILT = new THREE.Vector2(0.28, -0.22);
const STATIC_TIME = 1.4;

interface OffscreenHoloRig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  quad: THREE.Mesh;
}

// In-memory cache of baked static holo object URLs keyed by (rendererKey, cardId, variant, shaderId, mask)
const snapshotCache = new Map<string, Promise<string>>();
// Synchronous lookup for already-resolved snapshots so re-mounted previews render without flicker
const resolvedSnapshotCache = new Map<string, string>();

// Shared offscreen WebGL rig (1 context total across the entire app)
let sharedRig: OffscreenHoloRig | null = null;

// Serializes the synchronous WebGL draw + canvas readback across concurrent card requests
let renderQueue: Promise<void> = Promise.resolve();

/**
 * Lazily initializes the single shared offscreen Three.js rig used for one-shot holo baking.
 */
function getOffscreenRig(): OffscreenHoloRig {
  if (sharedRig) {
    return sharedRig;
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.setSize(SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  // Orthographic camera aligned to a 1x1 quad at z=0 with z=1.35 for natural edge fresnel falloff
  const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
  camera.position.set(0, 0, 1.35);

  const geometry = new THREE.PlaneGeometry(1, 1);
  const quad = new THREE.Mesh(geometry);
  scene.add(quad);

  // If the browser reclaims the offscreen WebGL context, discard the rig so it rebuilds on next bake
  renderer.domElement.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    sharedRig = null;
  });

  sharedRig = { renderer, scene, camera, quad };
  return sharedRig;
}

/**
 * Encodes the offscreen WebGL canvas into an in-memory object URL (or data URL fallback).
 */
function encodeCanvasSnapshot(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(URL.createObjectURL(blob));
            return;
          }
          try {
            resolve(canvas.toDataURL("image/png"));
          } catch (err) {
            reject(err);
          }
        },
        "image/webp",
        0.92,
      );
      return;
    }

    try {
      resolve(canvas.toDataURL("image/png"));
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Computes the canonical cache key for a baked holo card snapshot.
 */
export function getHoloSnapshotCacheKey(
  cardId: string,
  variant: CardVariant,
  shaderId: HoloShaderId,
  mask: CardHoloMaskMode,
  rendererKey = "default",
): string {
  return `${rendererKey}::${cardId}::${variant}::${shaderId}::${mask}`;
}

/**
 * Returns an already-baked holo snapshot URL synchronously if available in memory.
 */
export function getCachedCardHoloSnapshot<TCard extends BaseCollectibleCard>(
  cardId: string,
  variant: CardVariant,
  shaderId: HoloShaderId | undefined,
  cardRenderer: CardRendererAdapter<TCard>,
  holoMask?: CardHoloMaskMode,
): string | null {
  if (!shaderId || shaderId === "none") {
    return null;
  }
  const shaderConfig = HOLO_SHADERS[shaderId];
  const resolvedMask = normalizeMaskForVariant(
    holoMask ?? shaderConfig.defaultMask,
    variant,
  );
  const rendererKey = getCardRendererCacheId(cardRenderer);
  return (
    resolvedSnapshotCache.get(
      getHoloSnapshotCacheKey(
        cardId,
        variant,
        shaderId,
        resolvedMask,
        rendererKey,
      ),
    ) ?? null
  );
}

/**
 * Renders a single one-shot static image of a card with its exact GLSL holo shader
 * applied at a consistent flattering studio angle, caching the result in memory.
 */
export function renderCardHoloSnapshot<TCard extends BaseCollectibleCard>(
  card: TCard,
  variant: CardVariant,
  shaderId: Exclude<HoloShaderId, "none">,
  cardRenderer: CardRendererAdapter<TCard>,
  holoMask?: CardHoloMaskMode,
): Promise<string> {
  const shaderConfig = HOLO_SHADERS[shaderId];
  const resolvedMask = normalizeMaskForVariant(
    holoMask ?? shaderConfig.defaultMask,
    variant,
  );
  const rendererKey = getCardRendererCacheId(cardRenderer);
  const cacheKey = getHoloSnapshotCacheKey(
    card.id,
    variant,
    shaderId,
    resolvedMask,
    rendererKey,
  );

  const existing = snapshotCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    const rig = getOffscreenRig();
    const baseTexture = await renderCardFaceTexture(
      card,
      variant,
      rig.renderer.capabilities.getMaxAnisotropy(),
      cardRenderer,
    );

    // Run the WebGL draw and canvas readback sequentially so concurrent requests never collide
    return new Promise<string>((resolve, reject) => {
      renderQueue = renderQueue.then(async () => {
        const activeRig = getOffscreenRig();
        const material = new THREE.ShaderMaterial({
          vertexShader: shaderConfig.vertexShader,
          fragmentShader: shaderConfig.fragmentShader,
          uniforms: {
            uBaseTexture: { value: baseTexture },
            uTime: { value: STATIC_TIME },
            uIntensity: { value: shaderConfig.defaultIntensity },
            uMaskMode: { value: getHoloMaskUniformValue(resolvedMask) },
            uTilt: { value: STATIC_TILT },
            ...createHoloLayoutUniforms(cardRenderer.layoutRects),
          },
        });

        try {
          activeRig.quad.material = material;
          activeRig.renderer.clear();
          activeRig.renderer.render(activeRig.scene, activeRig.camera);
          const url = await encodeCanvasSnapshot(activeRig.renderer.domElement);
          resolvedSnapshotCache.set(cacheKey, url);
          resolve(url);
        } catch (err) {
          reject(err);
        } finally {
          material.dispose();
        }
      });
    });
  })();

  // Remove failed entries from the cache so transient errors can retry later
  promise.catch(() => {
    snapshotCache.delete(cacheKey);
  });

  snapshotCache.set(cacheKey, promise);
  return promise;
}
