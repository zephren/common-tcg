export {
  TcgUiProvider,
  useOptionalTcgUi,
  useTcgUi,
  type TcgUiContextValue,
  type TcgUiProviderProps,
} from "./context/TcgUiContext";

export {
  TcgAppProvider,
  useOptionalTcgApp,
  useTcgApp,
  type TcgAppCardTypeBucket,
  type TcgAppConfig,
  type TcgAppContextValue,
  type TcgAppCostCurveBucket,
  type TcgAppPackCategorySection,
  type TcgAppProviderProps,
  type TcgAppRoutes,
} from "./context/TcgAppContext";

export {
  AccountProvider,
  useAccount,
  type AccountContextValue,
  type AccountProviderProps,
} from "./context/AccountContext";

export type {
  CardFaceRenderProps,
  CardLayoutRect,
  CardLayoutRects,
  CardRendererAdapter,
} from "./types/cardRenderer";

export {
  DEFAULT_FLOAT_MOTION_CONFIG,
  FLOAT_MOTION_PRESETS,
  findMatchingFloatMotionPreset,
  getCardDefaultState,
  normalizeMaskForVariant,
  type EffectiveCardState,
  type FloatMotionConfig,
  type FloatMotionPreset,
  type FloatMotionPresetId,
  type HoloMaskMode,
  type HoloShaderConfig,
  type HoloShaderId,
} from "./types/cardViewer";

export {
  CARD_CORNER_RADIUS,
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  createCardEdgeGeometry,
  createCardFaceGeometry,
} from "./lib/cardGeometry";

export {
  CARD_FRAME_INNER_RECT,
  CARD_TEXTURE_HEIGHT,
  CARD_TEXTURE_WIDTH,
  DEFAULT_STANDARD_ART_ALIGN_Y,
  RULES_BOX_RECT,
  STANDARD_ART_RECT,
  getCardRendererCacheId,
  renderCardFaceTexture,
} from "./lib/cardTextureRenderer";

export {
  getCachedCardHoloSnapshot,
  getHoloSnapshotCacheKey,
  renderCardHoloSnapshot,
} from "./lib/cardHoloSnapshotRenderer";

export { useInView, type UseInViewOptions } from "./lib/useInView";

export {
  CARD_GRID_SCALED_SIZE,
  CARD_GRID_SIZE_OPTIONS,
  DEFAULT_CARD_GRID_SIZE,
  useCardGridSize,
  type CardGridSize,
  type CardGridSizeOption,
} from "./lib/useCardGridSize";

export {
  FINISH_ORDER,
  MASK_ORDER,
  VARIANT_ORDER,
  buildFactionLabelMap,
  buildRarityLabelMap,
  buildRarityOrderMap,
  formatCopyFinishLabel,
  formatFinishLabel,
  formatHoloMaskLabel,
  formatUtcCountdown,
  getFactionLabel,
  getPackSummaryTags,
  getRarityLabel,
  getRevealDramaTier,
  type PackSummaryTagOptions,
} from "./lib/collectionHelpers";

export {
  CARD_SORT_CATEGORY,
  DEFAULT_FINISH_FILTER_CATEGORIES,
  INITIAL_CARD_FILTERS,
  createCardFilterToken,
  createCardSortToken,
  createNumericComparisonParser,
  getActiveCardSortTokens,
  getCardFilterSuggestionGroups,
  groupCardItems,
  hasActiveCardFilterBarEntries,
  hasActiveCardFilters,
  isCardSortToken,
  matchesCardFilters,
  matchesFinishFilters,
  matchesNumericToken,
  sortCardItems,
  type CardFilterCategoryConfig,
  type CardFilterOptionConfig,
  type CardFilterSchema,
  type CardFilterState,
  type CardFilterSuggestionGroup,
  type CardFilterToken,
  type CardItemGroup,
  type CardSortDirection,
  type CardSortGroupDescriptor,
  type CardSortOptionConfig,
  type NumericComparisonParser,
  type NumericComparisonParserOptions,
} from "./lib/cardFilterEngine";

export {
  CardFilterBar,
  type CardFilterBarProps,
} from "./components/CardFilterBar/CardFilterBar";

export {
  ScaledCardFace,
  type ScaledCardFaceProps,
  type ScaledCardSize,
} from "./components/ScaledCardFace/ScaledCardFace";

export {
  CardViewer3D,
  type CardViewer3DProps,
} from "./components/CardViewer3D/CardViewer3D";

export {
  CardGrid,
  type CardGridProps,
  type CardGridSection,
} from "./components/CardGrid/CardGrid";

export {
  CardGridSizeSelector,
  type CardGridSizeSelectorProps,
} from "./components/CardGridSizeSelector/CardGridSizeSelector";

export {
  CardGridTile,
  type CardGridTileProps,
} from "./components/CardGridTile/CardGridTile";

export {
  NavSidebar,
  type NavSidebarItem,
  type NavSidebarProps,
} from "./components/NavSidebar/NavSidebar";

export {
  AuthModal,
  type AuthModalMode,
  type AuthModalProps,
} from "./components/AuthModal/AuthModal";

export {
  AccountModal,
  type AccountModalProps,
} from "./components/AccountModal/AccountModal";

export {
  AccountPanel,
  type AccountPanelProps,
} from "./components/AccountPanel/AccountPanel";

export {
  AccountRequiredGate,
  type AccountRequiredGateProps,
} from "./components/AccountRequiredGate/AccountRequiredGate";

export {
  CardHoverPreview,
  type CardHoverPreviewProps,
} from "./components/CardHoverPreview/CardHoverPreview";

export {
  CardInspectModal,
  type CardInspectContext,
  type CardInspectModalProps,
  type CardStackNode,
} from "./components/CardInspectModal/CardInspectModal";

export {
  CollectionCardModal,
  type CollectionCardModalProps,
  type OwnedFinishOption,
} from "./components/CollectionCardModal/CollectionCardModal";

export {
  PackCardCanvas3D,
  type PackCardCanvas3DProps,
  type PackRevealPhase,
} from "./components/PackCardCanvas3D/PackCardCanvas3D";

export {
  PACK_BOTTOM_Y,
  PACK_CRIMP_HEIGHT,
  PACK_SEAM_Y,
  PACK_TOP_Y,
  PACK_TOTAL_HEIGHT,
  PACK_WIDTH,
  createBoosterPackRig,
  type BoosterPackRig,
  type DrawPackEmblemFn,
} from "./components/PackCardCanvas3D/boosterPackMesh";

export {
  PackRevealStage,
  type PackRevealStageProps,
} from "./components/PackRevealStage/PackRevealStage";

export {
  buildBreakdownMatrix,
  buildDynamicFilterOptions,
  computeBaseCardStats,
  computeCategoricalDistribution,
  computeNumericDistribution,
  computeNumericSummary,
  formatMetricNumber,
  formatStatLabel,
  type BaseCardStatsOptions,
  type BaseCardStatsReport,
  type BreakdownMatrix,
  type DistributionBucket,
  type NumericDistribution,
  type NumericSummary,
} from "./lib/cardStats";

export {
  DistributionCard,
  type DistributionCardProps,
} from "./components/DistributionCard/DistributionCard";

export {
  BreakdownMatrixCard,
  type BreakdownMatrixCardProps,
} from "./components/BreakdownMatrixCard/BreakdownMatrixCard";

export { BoosterPacksView } from "./views/BoosterPacksView/BoosterPacksView";
export { InventoryView } from "./views/InventoryView/InventoryView";
export { DecksView } from "./views/DecksView/DecksView";
export { DeckBuilderView } from "./views/DeckBuilderView/DeckBuilderView";
export {
  MatchLobbyView,
  type MatchLobbyViewProps,
} from "./views/MatchLobbyView/MatchLobbyView";
export {
  AdminCardGridView,
  type AdminCardGridViewProps,
} from "./views/AdminCardGridView/AdminCardGridView";
export {
  AdminCardViewerView,
  type AdminCardViewerViewProps,
} from "./views/AdminCardViewerView/AdminCardViewerView";
export {
  AdminCardStatsView,
  type AdminCardStatsExtraTab,
  type AdminCardStatsViewProps,
} from "./views/AdminCardStatsView/AdminCardStatsView";
export {
  AdminCardPrintView,
  type AdminCardPrintViewProps,
} from "./views/AdminCardPrintView/AdminCardPrintView";

export {
  DEFAULT_CAMERA_BOUNDS,
  DEFAULT_CAMERA_PRESETS,
  TableCameraController,
  type TableCameraControllerOptions,
} from "./tabletop/cameraController";

export {
  CardSceneAssets,
  createCard3D,
  createCardPileMesh,
  createEmptySlotOutline,
  createMonolithMesh,
  tagHitTarget,
  type CreateCard3DOptions,
} from "./tabletop/cardMeshFactory";

export {
  getGridSlotTransform,
  getLinearHandCardTransform,
  getPileStackHeight,
  parseEngineZoneId,
  type GridSlotLayoutOptions,
  type LinearHandTransformOptions,
} from "./tabletop/layoutHelpers";

export {
  TabletopAnimationRunner,
  createBaseEngineAnimationHandlers,
  type BaseEngineAnimationHandlerOptions,
  type ResolveZoneTransformOptions,
} from "./tabletop/animationRunner";

export type {
  CameraBounds,
  CameraPreset,
  CardHighlightState,
  CardSceneAssetsHandle,
  MatchTable3DProps,
  PendingGhostCard,
  TabletopAnimationBatch,
  TabletopAnimationSpec,
  TabletopAnimationState,
  TabletopBoardModel,
  TabletopCameraConfig,
  TabletopCardVisual,
  TabletopCustomPropDescriptor,
  TabletopHandCardDescriptor,
  TabletopHandDescriptor,
  TabletopPileDescriptor,
  TabletopSlotDescriptor,
  TabletopSurfaceConfig,
  Transform3D,
  VisualEventAnimationContext,
  VisualEventAnimationHandler,
} from "./tabletop/types";

export { MatchTable3D } from "./components/MatchTable3D/MatchTable3D";
