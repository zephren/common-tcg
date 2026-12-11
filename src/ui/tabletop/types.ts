import type * as THREE from "three";
import type {
  ClientEngineState,
  VisualEvent,
} from "@zephren/tcg-engine";
import type { BaseCollectibleCard, CardVariant } from "../../types/card";
import type { CardRendererAdapter } from "../types/cardRenderer";
import type { HoloMaskMode, HoloShaderId } from "../types/cardViewer";

/** World-space 3D transform for placing cards, slots, or props on the tabletop. */
export interface Transform3D {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale?: number;
}

/** Named spherical orbit camera pose targeting a point on the tabletop. */
export interface CameraPreset {
  target: THREE.Vector3;
  radius: number;
  polar: number;
  azimuth: number;
}

/** Clamping bounds for orbit, zoom, and pan camera interactions. */
export interface CameraBounds {
  minRadius: number;
  maxRadius: number;
  minPolar: number;
  maxPolar: number;
  minPanX: number;
  maxPanX: number;
  minPanZ: number;
  maxPanZ: number;
}

/** Visual configuration for the 3D tabletop surface, border, fog, and divider lines. */
export interface TabletopSurfaceConfig {
  width: number;
  depth: number;
  thickness: number;
  surfaceColor: number;
  borderColor: number;
  fogColor: number;
  fogDensity: number;
  /** Pairs of world-space endpoints rendered as dashed divider lines across the mat. */
  dividerLines?: Array<[THREE.Vector3, THREE.Vector3]>;
}

/** Visual highlight ring treatment applied to a 3D card mesh. */
export type CardHighlightState = "none" | "hover" | "selected" | "target";

/** Declarative description of a single 3D card mesh rendered in a slot, pile, or hand. */
export interface TabletopCardVisual<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card?: TCard;
  /** Optional engine instance ID used to hide arriving cards while flying in. */
  instanceId?: string;
  faceDown?: boolean;
  acted?: boolean;
  highlight?: CardHighlightState;
  badgeText?: string;
  badgeEmphasized?: boolean;
  holoShader?: HoloShaderId;
  holoMask?: HoloMaskMode;
  variant?: CardVariant;
  /** Optional local position offset relative to its parent slot group. */
  localOffset?: THREE.Vector3;
  /** Optional local rotation override relative to its parent slot group. */
  localRotation?: THREE.Euler;
  scale?: number;
}

/** Declarative description of a tabletop slot containing zero or more stacked/clustered cards. */
export interface TabletopSlotDescriptor<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  id: string;
  /** Stable key used for live damage shake, attack hiding, and deferred-removal ghost cards. */
  zoneKey?: string;
  transform: Transform3D;
  emptyLabel?: string;
  highlighted?: boolean;
  cards: TabletopCardVisual<TCard>[];
  hitTarget?: THitTarget;
  /** Whether hovering this slot lifts it slightly on Y (defaults to true). */
  hoverLift?: boolean;
}

/** Declarative description of a stacked 3D card pile (e.g. deck, graveyard, exile). */
export interface TabletopPileDescriptor<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  id: string;
  zoneKey?: string;
  position: THREE.Vector3;
  count: number;
  faceDown: boolean;
  topCard?: TabletopCardVisual<TCard>;
  label: string;
  hitTarget?: THitTarget;
  hoverLift?: boolean;
}

/** Declarative description of a single card inside a player's 3D hand fan. */
export interface TabletopHandCardDescriptor<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  instanceId: string;
  visual: TabletopCardVisual<TCard>;
  transform: Transform3D;
  /** Stationary resting transform used for an invisible raycast hit plane while hovered. */
  restingTransform?: Transform3D;
  isHovered?: boolean;
  hitTarget?: THitTarget;
}

/** Declarative description of a player's hand zone (supports 2+ seats). */
export interface TabletopHandDescriptor<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  id: string;
  cards: TabletopHandCardDescriptor<TCard, THitTarget>[];
}

/** Declarative custom 3D prop (e.g. stronghold monolith, leader plinth, token counter). */
export interface TabletopCustomPropDescriptor<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  id: string;
  zoneKey?: string;
  position: THREE.Vector3;
  rotation?: THREE.Euler;
  hitTarget?: THitTarget;
  hoverLift?: boolean;
  buildMesh: (assets: CardSceneAssetsHandle<TCard>) => THREE.Object3D;
}

/** Minimal interface exposed to custom prop builders for accessing shared scene assets. */
export interface CardSceneAssetsHandle<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  readonly faceGeometry: THREE.ShapeGeometry;
  readonly edgeGeometry: THREE.ExtrudeGeometry;
  readonly slotOutlineGeometry: THREE.BufferGeometry;
  readonly ringOutlineGeometry: THREE.BufferGeometry;
  readonly hitPlaneGeometry: THREE.PlaneGeometry;
  readonly edgeMaterial: THREE.MeshStandardMaterial;
  readonly backMaterial: THREE.MeshStandardMaterial;
  readonly placeholderFrontMaterial: THREE.MeshStandardMaterial;
  readonly invisibleHitMaterial: THREE.MeshBasicMaterial;
  getCardFrontMaterial: (
    card: TCard,
    acted?: boolean,
    holoShader?: HoloShaderId,
    variant?: CardVariant,
    holoMask?: HoloMaskMode,
  ) => THREE.Material;
  /**
   * Ensures rasterization has started for a card's front texture.
   * Returns `null` if the texture is already ready on the GPU, or a Promise that settles once ready.
   */
  preloadCardFrontMaterial?: (
    card: TCard,
    acted?: boolean,
    holoShader?: HoloShaderId,
    variant?: CardVariant,
    holoMask?: HoloMaskMode,
  ) => Promise<void> | null;
  getBadgeTexture: (text: string, emphasized?: boolean) => THREE.CanvasTexture;
}

/** Declarative board state rendered into the tabletop's board group. */
export interface TabletopBoardModel<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  slots: TabletopSlotDescriptor<TCard, THitTarget>[];
  piles: TabletopPileDescriptor<TCard, THitTarget>[];
  props?: TabletopCustomPropDescriptor<TCard, THitTarget>[];
}

/**
 * A card already removed from engine state whose removal animation (e.g. flight to graveyard)
 * is still queued behind earlier animation beats, kept visible at its origin zone until flight begins.
 */
export interface PendingGhostCard<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  instanceId: string;
  card?: TCard;
  zoneKey: string;
  metadata?: Record<string, unknown>;
}

/** Snapshot of active animation holdbacks exposed to scene builders during reconciliation. */
export interface TabletopAnimationState<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  hiddenInstanceIds: ReadonlySet<string>;
  hiddenZoneKeys: ReadonlySet<string>;
  ghostCardsByZone: ReadonlyMap<string, PendingGhostCard<TCard>[]>;
  suppressedPileCardIds: ReadonlySet<string>;
}

/** Context passed to VisualEvent animation handlers when turning engine events into 3D specs. */
export interface VisualEventAnimationContext<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  state: ClientEngineState;
  events: VisualEvent[];
  getCardById: (cardId: string) => TCard | undefined;
}

/** Reusable animation primitives supported natively by TabletopAnimationRunner. */
export type TabletopAnimationSpec<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> =
  | {
      kind: "arc_flight";
      duration?: number;
      arcHeight?: number;
      from?: Transform3D;
      to?: Transform3D;
      card?: TCard;
      faceDown?: boolean;
      highlight?: CardHighlightState;
      holoShader?: HoloShaderId;
      holoMask?: HoloMaskMode;
      variant?: CardVariant;
      hideInstanceId?: string;
    }
  | {
      kind: "slide_under";
      duration?: number;
      from?: Transform3D;
      to?: Transform3D;
      card?: TCard;
      faceDown?: boolean;
      holoShader?: HoloShaderId;
      holoMask?: HoloMaskMode;
      variant?: CardVariant;
      hideInstanceId?: string;
    }
  | {
      kind: "lunge";
      duration?: number;
      from?: Transform3D;
      to?: Transform3D;
      card?: TCard;
      highlight?: CardHighlightState;
      holoShader?: HoloShaderId;
      holoMask?: HoloMaskMode;
      variant?: CardVariant;
      hideInstanceId?: string;
      hideZoneKey?: string | null;
    }
  | {
      kind: "impact";
      duration?: number;
      to?: Transform3D;
      targetZoneKey?: string | null;
      popupText?: string;
      ringColor?: number;
      shakeIntensity?: number;
    }
  | {
      kind: "spin_to_pile";
      duration?: number;
      arcHeight?: number;
      from?: Transform3D;
      to?: Transform3D;
      card?: TCard;
      faceDown?: boolean;
      holoShader?: HoloShaderId;
      holoMask?: HoloMaskMode;
      variant?: CardVariant;
      suppressPileCardId?: string;
      ghostOrigin?: PendingGhostCard<TCard>;
    }
  | {
      kind: "custom";
      duration: number;
      hideInstanceId?: string;
      hideZoneKey?: string | null;
      onStart?: (ctx: {
        layer: THREE.Group;
        assets: CardSceneAssetsHandle<TCard>;
      }) => void;
      onFrame?: (rawT: number) => void;
      onFinish?: (ctx: { layer: THREE.Group }) => void;
    };

/** Result returned by a VisualEventAnimationHandler. */
export interface TabletopAnimationBatch<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Consecutive events sharing the same parallelKey play simultaneously in one beat. */
  parallelKey?: string;
  specs: TabletopAnimationSpec<TCard>[];
}

/** Handler that maps a single `@zephren/tcg-engine` VisualEvent to one or more 3D animation specs. */
export type VisualEventAnimationHandler<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> = (
  event: VisualEvent,
  ctx: VisualEventAnimationContext<TCard>,
) => TabletopAnimationBatch<TCard> | TabletopAnimationSpec<TCard> | null;

/** Camera configuration passed into MatchTable3D. */
export interface TabletopCameraConfig {
  presets?: Record<string, CameraPreset>;
  initialPreset?: string;
  bounds?: Partial<CameraBounds>;
  /** Change `version` alongside `preset` to smoothly tween the camera to a named preset. */
  activePresetSignal?: { preset: string; version: number };
}

/** Props for the generalized MatchTable3D component. */
export interface MatchTable3DProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  /**
   * Declarative board model, or a builder function receiving the live animation holdback state
   * (so piles and slots can react to deferred removals cleanly).
   */
  board:
    | TabletopBoardModel<TCard, THitTarget>
    | ((
        animState: TabletopAnimationState<TCard>,
      ) => TabletopBoardModel<TCard, THitTarget>);
  /**
   * Declarative list of 3D hands (e.g. viewer + opponent, or 3–4 seats), or a builder function
   * receiving the currently hovered target and live animation holdback state.
   */
  hands:
    | TabletopHandDescriptor<TCard, THitTarget>[]
    | ((
        hoveredTarget: THitTarget | null,
        animState: TabletopAnimationState<TCard>,
      ) => TabletopHandDescriptor<TCard, THitTarget>[]);
  /** Optional card renderer override when not enclosed in `<TcgUiProvider>`. */
  cardRenderer?: CardRendererAdapter<TCard>;
  /** Optional overrides for table dimensions, colors, fog, and divider lines. */
  surface?: Partial<TabletopSurfaceConfig>;
  /** Optional camera presets, bounds, and preset-switch trigger signal. */
  camera?: TabletopCameraConfig;
  /** Engine visual events stream; new events (by ascending `id`) are enqueued automatically. */
  visualEvents?: VisualEvent[];
  /** Current engine state passed to animation handlers when resolving new visual events. */
  engineState?: ClientEngineState;
  /** Map of `VisualEvent.type` to animation handlers (e.g. base engine + game plugin events). */
  animationHandlers?: Record<string, VisualEventAnimationHandler<TCard>>;
  /** Lookup used by animation handlers to resolve card definitions by ID. */
  getCardById?: (cardId: string) => TCard | undefined;
  /** Equality check for hit targets so hover changes avoid redundant re-renders. */
  isSameHitTarget: (a: THitTarget | null, b: THitTarget | null) => boolean;
  /** Optional controlled hovered target; when omitted, hover state is managed internally. */
  hoveredTarget?: THitTarget | null;
  onHoverChange?: (target: THitTarget | null) => void;
  onHitClick?: (target: THitTarget) => void;
  onHitContextMenu?: (target: THitTarget) => void;
  className?: string;
}
