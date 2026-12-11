import * as THREE from "three";
import type {
  ClientEngineState,
  InstanceId,
  PlayerId,
  VisualEvent,
  ZoneId,
} from "@zephren/tcg-engine";
import type { BaseCollectibleCard, CardVariant } from "../../types/card";
import type { HoloMaskMode, HoloShaderId } from "../types/cardViewer";
import { createCard3D } from "./cardMeshFactory";
import type {
  CardSceneAssetsHandle,
  PendingGhostCard,
  TabletopAnimationBatch,
  TabletopAnimationSpec,
  TabletopAnimationState,
  Transform3D,
  VisualEventAnimationContext,
  VisualEventAnimationHandler,
} from "./types";

interface ActiveAnimation<TCard extends BaseCollectibleCard> {
  spec: TabletopAnimationSpec<TCard>;
  elapsed: number;
  duration: number;
  mesh?: THREE.Object3D;
  ringMesh?: THREE.Mesh;
  popupSprite?: THREE.Sprite;
}

type ActiveBatch<TCard extends BaseCollectibleCard> = ActiveAnimation<TCard>[];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function getSpecDuration<TCard extends BaseCollectibleCard>(
  spec: TabletopAnimationSpec<TCard>,
): number {
  switch (spec.kind) {
    case "arc_flight":
      return spec.duration ?? 0.36;
    case "slide_under":
      return spec.duration ?? 0.4;
    case "lunge":
      return spec.duration ?? 0.44;
    case "impact":
      return spec.duration ?? 0.34;
    case "spin_to_pile":
      return spec.duration ?? 0.44;
    case "custom":
      return spec.duration;
  }
}

function normalizeHandlerResult<TCard extends BaseCollectibleCard>(
  result: TabletopAnimationBatch<TCard> | TabletopAnimationSpec<TCard> | null,
): TabletopAnimationBatch<TCard> | null {
  if (!result) return null;
  if ("specs" in result) {
    return result.specs.length > 0 ? result : null;
  }
  return { specs: [result] };
}

/**
 * Plays queued 3D tabletop animations sequentially (merging consecutive events with
 * the same `parallelKey` into simultaneous beats) inside a dedicated transient Three.js layer.
 */
export class TabletopAnimationRunner<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  private static readonly MAX_TEXTURE_WAIT_SECONDS = 1.5;

  private readonly layer: THREE.Group;
  private readonly assets: CardSceneAssetsHandle<TCard>;
  private queue: ActiveBatch<TCard>[] = [];
  private activeBatch: ActiveBatch<TCard> | null = null;
  private pendingBatchWaitElapsed = 0;

  /** Cards whose static destination mesh should stay hidden while flying in. */
  readonly hiddenInstanceIds = new Set<string>();
  /** Zone keys whose static mesh should temporarily hide (e.g. while lunging to attack). */
  readonly hiddenZoneKeys = new Set<string>();
  /** Live X/Z shake offsets keyed by zone key during impact animations. */
  readonly shakeOffsets = new Map<string, THREE.Vector3>();

  constructor(layer: THREE.Group, assets: CardSceneAssetsHandle<TCard>) {
    this.layer = layer;
    this.assets = assets;
  }

  /**
   * Returns a read-only snapshot of active animation holdbacks for scene reconciliation.
   */
  getAnimationState(): TabletopAnimationState<TCard> {
    return {
      hiddenInstanceIds: this.getEffectiveHiddenInstanceIds(),
      hiddenZoneKeys: this.hiddenZoneKeys,
      ghostCardsByZone: this.getPendingGhostCardsByZone(),
      suppressedPileCardIds: this.getSuppressedPileCardIds(),
    };
  }

  /**
   * Includes both actively hidden instances and queued arriving (`arc_flight` / `slide_under`)
   * instances so drawn or played cards never flash at their destination before their flight starts.
   */
  private getEffectiveHiddenInstanceIds(): ReadonlySet<string> {
    if (this.queue.length === 0) {
      return this.hiddenInstanceIds;
    }
    const ids = new Set<string>(this.hiddenInstanceIds);
    for (const batch of this.queue) {
      for (const anim of batch) {
        const spec = anim.spec;
        if (
          (spec.kind === "arc_flight" || spec.kind === "slide_under") &&
          spec.hideInstanceId
        ) {
          ids.add(spec.hideInstanceId);
        }
      }
    }
    return ids;
  }

  /**
   * Kicks off async card face rasterization for every face-up card in a batch.
   * Returns true if at least one card in the batch is still waiting for its texture.
   */
  private ensureBatchTextures(batch: ActiveBatch<TCard>): boolean {
    if (!this.assets.preloadCardFrontMaterial) return false;
    let waiting = false;
    for (const anim of batch) {
      const spec = anim.spec;
      if (
        (spec.kind === "arc_flight" ||
          spec.kind === "slide_under" ||
          spec.kind === "lunge" ||
          spec.kind === "spin_to_pile") &&
        spec.card &&
        !(spec.kind !== "lunge" && spec.faceDown)
      ) {
        const pending = this.assets.preloadCardFrontMaterial(
          spec.card,
          false,
          spec.holoShader ?? "none",
          spec.variant,
          spec.holoMask,
        );
        if (pending !== null) {
          waiting = true;
        }
      }
    }
    return waiting;
  }

  /**
   * Returns cards whose `spin_to_pile` removal animation is still queued behind earlier beats,
   * grouped by their origin `zoneKey` so they remain visible on the board until flight starts.
   */
  getPendingGhostCardsByZone(): Map<string, PendingGhostCard<TCard>[]> {
    const byZone = new Map<string, PendingGhostCard<TCard>[]>();
    const arrivingIds = new Set<string>();

    const recordArriving = (batch: ActiveBatch<TCard>) => {
      for (const anim of batch) {
        const spec = anim.spec;
        if (
          (spec.kind === "arc_flight" || spec.kind === "slide_under") &&
          spec.hideInstanceId
        ) {
          arrivingIds.add(spec.hideInstanceId);
        }
      }
    };

    if (this.activeBatch) {
      recordArriving(this.activeBatch);
    }

    for (const batch of this.queue) {
      for (const anim of batch) {
        const spec = anim.spec;
        if (
          (spec.kind === "arc_flight" || spec.kind === "slide_under") &&
          spec.hideInstanceId
        ) {
          arrivingIds.add(spec.hideInstanceId);
          continue;
        }
        if (spec.kind !== "spin_to_pile" || !spec.ghostOrigin) continue;

        const ghost = spec.ghostOrigin;
        if (
          arrivingIds.has(ghost.instanceId) ||
          this.hiddenInstanceIds.has(ghost.instanceId) ||
          this.hiddenZoneKeys.has(ghost.zoneKey)
        ) {
          continue;
        }
        const list = byZone.get(ghost.zoneKey) ?? [];
        list.push(ghost);
        byZone.set(ghost.zoneKey, list);
      }
    }

    return byZone;
  }

  /**
   * Returns instance IDs of cards whose pile flight animation is queued or currently playing,
   * so destination piles (e.g. graveyard) don't show them before they arrive.
   */
  getSuppressedPileCardIds(): Set<string> {
    const ids = new Set<string>();
    const collect = (batch: ActiveBatch<TCard>) => {
      for (const anim of batch) {
        if (
          anim.spec.kind === "spin_to_pile" &&
          anim.spec.suppressPileCardId
        ) {
          ids.add(anim.spec.suppressPileCardId);
        }
      }
    };
    if (this.activeBatch) collect(this.activeBatch);
    for (const batch of this.queue) collect(batch);
    return ids;
  }

  /**
   * Translates a list of `@zephren/tcg-engine` VisualEvents using registered handlers and
   * enqueues them, merging consecutive events with matching `parallelKey` into parallel beats.
   */
  enqueueVisualEvents(
    events: VisualEvent[],
    state: ClientEngineState,
    handlers: Record<string, VisualEventAnimationHandler<TCard>>,
    getCardById: (cardId: string) => TCard | undefined,
  ): void {
    const ctx: VisualEventAnimationContext<TCard> = {
      state,
      events,
      getCardById,
    };

    let currentParallelKey: string | undefined;
    let currentBatch: ActiveBatch<TCard> | null = null;

    const flushBatch = () => {
      if (currentBatch && currentBatch.length > 0) {
        this.ensureBatchTextures(currentBatch);
        this.queue.push(currentBatch);
      }
      currentBatch = null;
      currentParallelKey = undefined;
    };

    for (const event of events) {
      const handler = handlers[event.type];
      if (!handler) continue;
      const normalized = normalizeHandlerResult(handler(event, ctx));
      if (!normalized) continue;

      const anims: ActiveAnimation<TCard>[] = normalized.specs.map((spec) => ({
        spec,
        elapsed: 0,
        duration: Math.max(0.01, getSpecDuration(spec)),
      }));

      if (normalized.parallelKey && normalized.parallelKey === currentParallelKey && currentBatch) {
        currentBatch.push(...anims);
      } else {
        flushBatch();
        currentParallelKey = normalized.parallelKey;
        currentBatch = anims;
        if (!normalized.parallelKey) {
          flushBatch();
        }
      }
    }

    flushBatch();
  }

  /** Enqueues a single pre-built batch of animation specs directly. */
  enqueueSpecs(specs: TabletopAnimationSpec<TCard>[]): void {
    if (specs.length === 0) return;
    const batch: ActiveBatch<TCard> = specs.map((spec) => ({
      spec,
      elapsed: 0,
      duration: Math.max(0.01, getSpecDuration(spec)),
    }));
    this.ensureBatchTextures(batch);
    this.queue.push(batch);
  }

  private startBatch(batch: ActiveBatch<TCard>): void {
    this.activeBatch = batch;
    for (const anim of batch) {
      const spec = anim.spec;

      switch (spec.kind) {
        case "arc_flight": {
          const mesh = createCard3D(this.assets, {
            card: spec.card,
            faceDown: spec.faceDown ?? !spec.card,
            highlight: spec.highlight,
            holoShader: spec.holoShader,
            holoMask: spec.holoMask,
            variant: spec.variant,
          });
          if (spec.hideInstanceId) {
            this.hiddenInstanceIds.add(spec.hideInstanceId);
          }
          this.layer.add(mesh);
          anim.mesh = mesh;
          break;
        }
        case "slide_under": {
          const mesh = createCard3D(this.assets, {
            card: spec.card,
            faceDown: spec.faceDown ?? !spec.card,
            holoShader: spec.holoShader,
            holoMask: spec.holoMask,
            variant: spec.variant,
          });
          if (spec.hideInstanceId) {
            this.hiddenInstanceIds.add(spec.hideInstanceId);
          }
          this.layer.add(mesh);
          anim.mesh = mesh;
          break;
        }
        case "lunge": {
          const mesh = createCard3D(this.assets, {
            card: spec.card,
            highlight: spec.highlight ?? "target",
            holoShader: spec.holoShader,
            holoMask: spec.holoMask,
            variant: spec.variant,
          });
          if (spec.hideInstanceId) {
            this.hiddenInstanceIds.add(spec.hideInstanceId);
          }
          if (spec.hideZoneKey) {
            this.hiddenZoneKeys.add(spec.hideZoneKey);
          }
          this.layer.add(mesh);
          anim.mesh = mesh;
          break;
        }
        case "impact": {
          if (spec.to) {
            const ringGeom = new THREE.RingGeometry(0.95, 1.25, 32);
            const ringMat = new THREE.MeshBasicMaterial({
              color: spec.ringColor ?? 0xffffff,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.9,
            });
            const ringMesh = new THREE.Mesh(ringGeom, ringMat);
            ringMesh.rotation.x = -Math.PI / 2;
            ringMesh.position.copy(spec.to.position);
            ringMesh.position.y += 0.12;
            this.layer.add(ringMesh);
            anim.ringMesh = ringMesh;

            if (spec.popupText) {
              const popupSprite = new THREE.Sprite(
                new THREE.SpriteMaterial({
                  map: this.assets.getBadgeTexture(spec.popupText, true),
                  transparent: true,
                  depthWrite: false,
                }),
              );
              popupSprite.scale.set(1.75, 0.42, 1);
              popupSprite.position.copy(spec.to.position);
              popupSprite.position.y += 1.0;
              this.layer.add(popupSprite);
              anim.popupSprite = popupSprite;
            }
          }
          break;
        }
        case "spin_to_pile": {
          const mesh = createCard3D(this.assets, {
            card: spec.card,
            faceDown: spec.faceDown ?? !spec.card,
            holoShader: spec.holoShader,
            holoMask: spec.holoMask,
            variant: spec.variant,
          });
          this.layer.add(mesh);
          anim.mesh = mesh;
          break;
        }
        case "custom": {
          if (spec.hideInstanceId) {
            this.hiddenInstanceIds.add(spec.hideInstanceId);
          }
          if (spec.hideZoneKey) {
            this.hiddenZoneKeys.add(spec.hideZoneKey);
          }
          spec.onStart?.({ layer: this.layer, assets: this.assets });
          break;
        }
      }
    }
  }

  private finishBatch(batch: ActiveBatch<TCard>): void {
    for (const anim of batch) {
      if (anim.mesh) this.layer.remove(anim.mesh);
      if (anim.ringMesh) {
        this.layer.remove(anim.ringMesh);
        anim.ringMesh.geometry.dispose();
        (anim.ringMesh.material as THREE.Material).dispose();
      }
      if (anim.popupSprite) {
        this.layer.remove(anim.popupSprite);
        (anim.popupSprite.material as THREE.Material).dispose();
      }

      const spec = anim.spec;
      if (
        spec.kind === "arc_flight" ||
        spec.kind === "slide_under" ||
        spec.kind === "lunge" ||
        spec.kind === "custom"
      ) {
        if (spec.hideInstanceId) {
          this.hiddenInstanceIds.delete(spec.hideInstanceId);
        }
      }
      if (spec.kind === "lunge" || spec.kind === "custom") {
        if (spec.hideZoneKey) {
          this.hiddenZoneKeys.delete(spec.hideZoneKey);
        }
      }
      if (spec.kind === "impact" && spec.targetZoneKey) {
        this.shakeOffsets.delete(spec.targetZoneKey);
      }
      if (spec.kind === "custom") {
        spec.onFinish?.({ layer: this.layer });
      }
    }
    this.activeBatch = null;
  }

  /**
   * Steps the current animation batch forward. Returns `needsSync: true` whenever a batch
   * starts or finishes so the scene can hide/reveal arriving or departing cards cleanly.
   */
  update(dt: number): { needsSync: boolean } {
    let needsSync = false;

    if (!this.activeBatch && this.queue.length > 0) {
      const peek = this.queue[0];
      // Wait briefly for face-up card textures to finish rasterizing so cards drawn
      // from the deck display their rendered face instead of a blank placeholder.
      if (
        this.ensureBatchTextures(peek) &&
        this.pendingBatchWaitElapsed <
          TabletopAnimationRunner.MAX_TEXTURE_WAIT_SECONDS
      ) {
        this.pendingBatchWaitElapsed += dt;
        return { needsSync };
      }
      this.pendingBatchWaitElapsed = 0;
      const next = this.queue.shift()!;
      this.startBatch(next);
      needsSync = true;
    }

    if (!this.activeBatch) {
      return { needsSync };
    }

    let allDone = true;
    for (const anim of this.activeBatch) {
      anim.elapsed += dt;
      const rawT = Math.min(1, anim.elapsed / anim.duration);
      if (rawT < 1) allDone = false;

      this.applyAnimationFrame(anim, rawT);
    }

    if (allDone) {
      this.finishBatch(this.activeBatch);
      needsSync = true;
    }

    return { needsSync };
  }

  private applyAnimationFrame(
    anim: ActiveAnimation<TCard>,
    rawT: number,
  ): void {
    const spec = anim.spec;

    switch (spec.kind) {
      case "arc_flight": {
        if (!anim.mesh || !spec.from || !spec.to) return;
        const t = easeOutCubic(rawT);
        anim.mesh.position.lerpVectors(spec.from.position, spec.to.position, t);
        anim.mesh.position.y += Math.sin(t * Math.PI) * (spec.arcHeight ?? 2.3);
        const qFrom = new THREE.Quaternion().setFromEuler(spec.from.rotation);
        const qTo = new THREE.Quaternion().setFromEuler(spec.to.rotation);
        anim.mesh.quaternion.slerpQuaternions(qFrom, qTo, t);
        const scaleFrom = spec.from.scale ?? 1;
        const scaleTo = spec.to.scale ?? 1;
        if (scaleFrom !== 1 || scaleTo !== 1) {
          anim.mesh.scale.setScalar(
            THREE.MathUtils.lerp(scaleFrom, scaleTo, t),
          );
        }
        return;
      }
      case "slide_under": {
        if (!anim.mesh || !spec.from || !spec.to) return;
        const t = easeInOutQuad(rawT);
        anim.mesh.position.lerpVectors(spec.from.position, spec.to.position, t);
        // Approach the host slot, dip slightly below tabletop height, and tuck underneath
        const dip =
          rawT < 0.65
            ? Math.sin((rawT / 0.65) * Math.PI) * 0.9
            : -0.06 * ((rawT - 0.65) / 0.35);
        anim.mesh.position.y += dip;
        anim.mesh.position.z += rawT > 0.6 ? (rawT - 0.6) * 0.85 : 0;
        const qFrom = new THREE.Quaternion().setFromEuler(spec.from.rotation);
        const qTo = new THREE.Quaternion().setFromEuler(spec.to.rotation);
        anim.mesh.quaternion.slerpQuaternions(qFrom, qTo, t);
        const scaleFrom = spec.from.scale ?? 1;
        const scaleTo = spec.to.scale ?? 1;
        if (scaleFrom !== 1 || scaleTo !== 1) {
          anim.mesh.scale.setScalar(
            THREE.MathUtils.lerp(scaleFrom, scaleTo, t),
          );
        }
        return;
      }
      case "lunge": {
        if (!anim.mesh || !spec.from || !spec.to) return;
        // Leap out to target (peak impact at 52%), then spring cleanly back to home slot
        const lungeT =
          rawT <= 0.52
            ? easeOutCubic(rawT / 0.52)
            : 1 - easeInOutQuad((rawT - 0.52) / 0.48);
        anim.mesh.position.lerpVectors(
          spec.from.position,
          spec.to.position,
          lungeT * 0.82,
        );
        anim.mesh.position.y +=
          Math.sin(lungeT * Math.PI * 0.85) * 2.0 + lungeT * 0.6;
        anim.mesh.rotation.copy(spec.from.rotation);
        anim.mesh.rotation.x += lungeT * 0.25;
        return;
      }
      case "impact": {
        if (spec.targetZoneKey) {
          const intensity = spec.shakeIntensity ?? 1;
          const decay = 1 - rawT;
          const shakeX = Math.sin(rawT * Math.PI * 8) * 0.28 * decay * intensity;
          const shakeZ = Math.cos(rawT * Math.PI * 7) * 0.14 * decay * intensity;
          this.shakeOffsets.set(
            spec.targetZoneKey,
            new THREE.Vector3(shakeX, 0, shakeZ),
          );
        }
        if (anim.ringMesh) {
          const s = 1 + rawT * 1.4;
          anim.ringMesh.scale.set(s, s, 1);
          (anim.ringMesh.material as THREE.MeshBasicMaterial).opacity =
            0.9 * (1 - rawT);
        }
        if (anim.popupSprite && spec.to) {
          anim.popupSprite.position.y = spec.to.position.y + 1.0 + rawT * 1.3;
          (anim.popupSprite.material as THREE.SpriteMaterial).opacity =
            1 - Math.pow(rawT, 2);
        }
        return;
      }
      case "spin_to_pile": {
        if (!anim.mesh || !spec.from || !spec.to) return;
        const t = easeInOutQuad(rawT);
        anim.mesh.position.lerpVectors(spec.from.position, spec.to.position, t);
        anim.mesh.position.y += Math.sin(t * Math.PI) * (spec.arcHeight ?? 3.6);
        anim.mesh.rotation.copy(spec.from.rotation);
        anim.mesh.rotation.z += t * Math.PI * 1.5;
        return;
      }
      case "custom": {
        spec.onFrame?.(rawT);
      }
    }
  }

  dispose(): void {
    if (this.activeBatch) {
      this.finishBatch(this.activeBatch);
    }
    this.queue = [];
    this.pendingBatchWaitElapsed = 0;
    this.hiddenInstanceIds.clear();
    this.hiddenZoneKeys.clear();
    this.shakeOffsets.clear();
  }
}

interface BaseCardDrawnPayload {
  playerId: PlayerId;
  entityId?: InstanceId;
  cardId?: string;
}

interface BaseCardDiscardedPayload {
  playerId: PlayerId;
  entityId: InstanceId;
  cardId: string;
}

export interface ResolveZoneTransformOptions {
  faceUp?: boolean;
  /** Entity ID of the card being animated, when known (e.g. for resolving its exact hand slot). */
  entityId?: InstanceId;
  /** Current client engine state snapshot for the visual event batch. */
  state?: ClientEngineState;
  /** Full visual event batch currently being translated. */
  events?: VisualEvent[];
  /** The specific visual event being translated. */
  event?: VisualEvent;
}

export interface BaseEngineAnimationHandlerOptions {
  /** Resolves a zoneId (e.g. `p1:deck`, `p1:hand`, `p1:graveyard`) to a 3D Transform3D. */
  resolveZoneTransform: (
    zoneId: ZoneId,
    slotIndex?: number,
    options?: ResolveZoneTransformOptions,
  ) => Transform3D | undefined;
  /** Optional resolver for game-specific card cosmetic appearance (holo finish / art variant). */
  resolveCardAppearance?: (
    entityId: InstanceId,
    state: ClientEngineState,
  ) =>
    | {
        holoShader?: HoloShaderId;
        variant?: CardVariant;
        holoMask?: HoloMaskMode;
      }
    | undefined;
}

/**
 * Creates default VisualEvent animation handlers for `@zephren/tcg-engine`'s built-in
 * `base:card_drawn` and `base:card_discarded` events so games get draw/discard animations for free.
 */
export function createBaseEngineAnimationHandlers<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(
  options: BaseEngineAnimationHandlerOptions,
): Record<string, VisualEventAnimationHandler<TCard>> {
  return {
    "base:card_drawn": (event, ctx) => {
      const p = event.payload as BaseCardDrawnPayload;
      const card = p.cardId ? ctx.getCardById(p.cardId) : undefined;
      const appearance = p.entityId
        ? options.resolveCardAppearance?.(p.entityId, ctx.state)
        : undefined;
      return {
        kind: "arc_flight",
        duration: 0.34,
        arcHeight: 2.2,
        card,
        faceDown: !card,
        holoShader: appearance?.holoShader,
        variant: appearance?.variant,
        holoMask: appearance?.holoMask,
        hideInstanceId: p.entityId,
        from: options.resolveZoneTransform(`${p.playerId}:deck`, undefined, {
          state: ctx.state,
          events: ctx.events,
          event,
        }),
        to: options.resolveZoneTransform(`${p.playerId}:hand`, undefined, {
          faceUp: Boolean(card),
          entityId: p.entityId,
          state: ctx.state,
          events: ctx.events,
          event,
        }),
      };
    },
    "base:card_discarded": (event, ctx) => {
      const p = event.payload as BaseCardDiscardedPayload;
      const card = ctx.getCardById(p.cardId);
      const appearance = options.resolveCardAppearance?.(p.entityId, ctx.state);
      return {
        kind: "spin_to_pile",
        duration: 0.4,
        card,
        faceDown: !card,
        holoShader: appearance?.holoShader,
        variant: appearance?.variant,
        holoMask: appearance?.holoMask,
        suppressPileCardId: p.entityId,
        from: options.resolveZoneTransform(`${p.playerId}:hand`, undefined, {
          entityId: p.entityId,
          state: ctx.state,
          events: ctx.events,
          event,
        }),
        to: options.resolveZoneTransform(
          `${p.playerId}:graveyard`,
          undefined,
          {
            state: ctx.state,
            events: ctx.events,
            event,
          },
        ),
      };
    },
  };
}
