import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  FastForward,
  Frame,
  Library,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
} from "lucide-react";
import { Badge, Button, Card, type ModalService } from "@zephren/common/ui";
import { HOLO_SHADERS } from "../../../shaders";
import type {
  BaseCollectibleCard,
  RarityDescriptor,
  RevealDramaTier,
} from "../../../types/card";
import type { BoosterPackConfig, PulledPackCard } from "../../../types/pack";
import { useOptionalTcgApp } from "../../context/TcgAppContext";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import { renderCardFaceTexture } from "../../lib/cardTextureRenderer";
import {
  formatFinishLabel,
  formatHoloMaskLabel,
  getRarityLabel,
  getRevealDramaTier,
} from "../../lib/collectionHelpers";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import {
  normalizeMaskForVariant,
  type EffectiveCardState,
} from "../../types/cardViewer";
import { CollectionCardModal } from "../CollectionCardModal/CollectionCardModal";
import {
  PackCardCanvas3D,
  type PackRevealPhase,
} from "../PackCardCanvas3D/PackCardCanvas3D";
import { ScaledCardFace } from "../ScaledCardFace/ScaledCardFace";
import "./PackRevealStage.css";

export interface PackRevealStageProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  pack: BoosterPackConfig<string, string, string>;
  /** Pulled cards once claimed (or when reviewing/replaying); null while sealed and unclaimed. */
  cards: PulledPackCard[] | null;
  initialRevealedAll?: boolean;
  /** Called when the player tears open an unclaimed daily pack. */
  onClaimPack?: () => Promise<PulledPackCard[]>;
  onBackToPacks: () => void;
  onGoToInventory: () => void;
  /** Optional overrides; default to values provided by `<TcgAppProvider>` / `<TcgUiProvider>`. */
  getCardById?: (cardId: string) => TCard | undefined;
  cardRenderer?: CardRendererAdapter<TCard>;
  rarities?: readonly RarityDescriptor[];
  modalService?: ModalService;
}

type RevealStageMode = "spotlight" | "summary";

/**
 * Builds the Three.js shader state for a pulled booster card.
 */
function buildEffectiveCardState(
  pulled: PulledPackCard,
): EffectiveCardState {
  if (pulled.holoShader === "none") {
    return {
      variant: pulled.variant,
      shaderId: "none",
      mask: "full-face",
      intensity: 0,
    };
  }

  const shader = HOLO_SHADERS[pulled.holoShader];
  return {
    variant: pulled.variant,
    shaderId: pulled.holoShader,
    mask: normalizeMaskForVariant(
      pulled.holoMask ?? shader.defaultMask,
      pulled.variant,
    ),
    intensity: shader.defaultIntensity,
  };
}

/**
 * Animated 3D booster pack opening stage:
 * 1. Sealed 3D grayscale foil pouch with drag-to-inspect and top-seam tear-open interaction.
 * 2. One-by-one 3D card spotlight with pouch emergence, tiered flip choreography, and drag inspection.
 * 3. Summary grid with full 3D modal inspection and Replay Opening (from the sealed pack).
 */
export function PackRevealStage<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  pack,
  cards,
  initialRevealedAll = false,
  onClaimPack,
  onBackToPacks,
  onGoToInventory,
  getCardById: getCardByIdProp,
  cardRenderer: cardRendererProp,
  rarities: raritiesProp,
  modalService: modalServiceProp,
}: PackRevealStageProps<TCard>): React.ReactElement {
  const appCtx = useOptionalTcgApp<TCard>();
  const uiCtx = useOptionalTcgUi<TCard>();

  const cardRenderer = cardRendererProp ?? uiCtx?.cardRenderer;
  const rarities = raritiesProp ?? uiCtx?.rarities;
  const getCardById = getCardByIdProp ?? appCtx?.getCardById;
  const modalService = modalServiceProp ?? appCtx?.modalService;

  if (!cardRenderer) {
    throw new Error(
      "PackRevealStage requires a `cardRenderer` prop or an enclosing <TcgUiProvider>.",
    );
  }
  if (!getCardById) {
    throw new Error(
      "PackRevealStage requires a `getCardById` prop or an enclosing <TcgAppProvider> with `cards`.",
    );
  }

  const resolvedCards = cards ?? [];
  const hasCards = resolvedCards.length > 0;

  const [stageMode, setStageMode] = useState<RevealStageMode>(
    initialRevealedAll && hasCards ? "summary" : "spotlight",
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [phase, setPhase] = useState<PackRevealPhase>("sealed");
  const [isClaiming, setIsClaiming] = useState<boolean>(false);
  const [tearError, setTearError] = useState<string>("");
  const [revealedIndices, setRevealedIndices] = useState<Set<number>>(() =>
    initialRevealedAll && hasCards
      ? new Set(resolvedCards.map((_, idx) => idx))
      : new Set(),
  );

  const isClaimingRef = useRef<boolean>(false);

  // Pre-warm card textures in the background as soon as pulled cards are available
  useEffect(() => {
    if (!cards || cards.length === 0) return;
    for (const pulled of cards) {
      const cardDef = getCardById(pulled.cardId);
      if (!cardDef) continue;
      void renderCardFaceTexture(
        cardDef,
        pulled.variant,
        8,
        cardRenderer,
      ).catch(() => {
        // Ignore background prefetch errors; active canvas handles fallback rendering
      });
    }
  }, [cards, getCardById, cardRenderer]);

  const activePulled = resolvedCards[activeIndex];
  const activeCardDef = activePulled
    ? getCardById(activePulled.cardId)
    : undefined;

  const activeEffectiveState = useMemo<EffectiveCardState | undefined>(() => {
    if (!activeCardDef || !activePulled) return undefined;
    return buildEffectiveCardState(activePulled);
  }, [activeCardDef, activePulled]);

  const activeDramaTier = useMemo<RevealDramaTier>(
    () =>
      activePulled ? getRevealDramaTier(activePulled, rarities) : "standard",
    [activePulled, rarities],
  );

  const holoCount = useMemo(
    () => resolvedCards.filter((card) => card.holoShader !== "none").length,
    [resolvedCards],
  );

  const fullArtCount = useMemo(
    () => resolvedCards.filter((card) => card.variant === "full-art").length,
    [resolvedCards],
  );

  const totalSlotCount = hasCards ? resolvedCards.length : pack.slots.length;
  const isLastCard = activeIndex >= resolvedCards.length - 1;
  const remainingStackCount = Math.max(0, totalSlotCount - 1 - activeIndex);

  const handleCommitTear = useCallback(() => {
    if (phase !== "sealed" || isClaimingRef.current) return;

    setTearError("");
    setPhase("tearing");

    // Claim the daily pack from the backend if cards have not been pulled yet
    if (!hasCards && onClaimPack) {
      isClaimingRef.current = true;
      setIsClaiming(true);
      void onClaimPack()
        .catch((err) => {
          setTearError(
            err instanceof Error
              ? err.message
              : "Failed to open booster pack.",
          );
          setPhase("sealed");
        })
        .finally(() => {
          isClaimingRef.current = false;
          setIsClaiming(false);
        });
    }
  }, [phase, hasCards, onClaimPack]);

  const handleFlipCurrent = useCallback(() => {
    setPhase((prev) => (prev === "facedown" ? "flipping" : prev));
  }, []);

  const handleAdvanceCurrent = useCallback(() => {
    setPhase((prev) => (prev === "revealed" ? "exiting" : prev));
  }, []);

  const handlePhaseComplete = useCallback(
    (completedPhase: PackRevealPhase) => {
      if (completedPhase === "tearing") {
        setPhase("intro");
        return;
      }

      if (completedPhase === "intro" || completedPhase === "dealing") {
        setPhase("facedown");
        return;
      }

      if (completedPhase === "flipping") {
        setRevealedIndices((prev) => {
          if (prev.has(activeIndex)) return prev;
          const next = new Set(prev);
          next.add(activeIndex);
          return next;
        });
        setPhase("revealed");
        return;
      }

      if (completedPhase === "exiting") {
        if (activeIndex + 1 < resolvedCards.length) {
          setActiveIndex((prev) => prev + 1);
          setPhase("dealing");
        } else {
          setStageMode("summary");
        }
      }
    },
    [activeIndex, resolvedCards.length],
  );

  const handleSkipToSummary = () => {
    if (!hasCards) return;
    setRevealedIndices(new Set(resolvedCards.map((_, idx) => idx)));
    setStageMode("summary");
  };

  const handleReplayOpening = () => {
    if (!hasCards) return;
    setActiveIndex(0);
    setRevealedIndices(new Set());
    setTearError("");
    setPhase("sealed");
    setStageMode("spotlight");
  };

  const handleInspectPulledCard = (pulled: PulledPackCard) => {
    const cardDef = getCardById(pulled.cardId);
    if (!cardDef || !modalService) return;
    modalService.open(CollectionCardModal, {
      card: cardDef,
      finishes: [
        {
          shaderId: pulled.holoShader,
          holoMask: pulled.holoMask,
          variant: pulled.variant,
          quantity: 1,
        },
      ],
      initialFinish: pulled.holoShader,
      initialMask: pulled.holoMask,
      initialVariant: pulled.variant,
    });
  };

  // Keyboard shortcuts (Space / Enter) to tear sealed pack, flip face-down cards, and advance
  useEffect(() => {
    if (stageMode !== "spotlight") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "BUTTON" ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "A")
      ) {
        return;
      }

      if (phase === "sealed") {
        event.preventDefault();
        handleCommitTear();
      } else if (phase === "facedown") {
        event.preventDefault();
        handleFlipCurrent();
      } else if (phase === "revealed") {
        event.preventDefault();
        handleAdvanceCurrent();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    stageMode,
    phase,
    handleCommitTear,
    handleFlipCurrent,
    handleAdvanceCurrent,
  ]);

  if (stageMode === "spotlight") {
    const isPackClosedPhase = phase === "sealed" || phase === "tearing";
    const isActiveHolo = activePulled
      ? activePulled.holoShader !== "none"
      : false;
    const showBurstEffect =
      phase === "tearing" ||
      phase === "intro" ||
      (phase === "flipping" && activeDramaTier !== "standard");

    const toolbarSubtitle =
      phase === "sealed"
        ? "Drag across the top seam to tear open your daily booster pack, or drag the pouch to inspect it in 3D."
        : phase === "tearing"
          ? "Tearing open the foil seal..."
          : phase === "revealed"
            ? "Drag to inspect the 3D card and finish, then continue to the next card."
            : "Click the 3D card or press Space to flip and reveal.";

    return (
      <div className="tcg-pack-reveal">
        <Card size="md" className="tcg-pack-reveal-toolbar">
          <div className="tcg-pack-reveal-summary">
            <div className="tcg-pack-reveal-title-row">
              <h2 className="tcg-pack-reveal-title">{pack.name}</h2>
              <Badge size="sm">
                {phase === "sealed"
                  ? "Sealed Pack"
                  : phase === "tearing"
                    ? "Opening Pack"
                    : `Card ${activeIndex + 1} of ${totalSlotCount}`}
              </Badge>
            </div>
            <p className="tcg-pack-reveal-subtitle">{toolbarSubtitle}</p>
          </div>

          <div className="tcg-pack-reveal-actions">
            {hasCards && (
              <Button
                variant="secondary"
                size="md"
                icon={<FastForward size={16} />}
                onClick={handleSkipToSummary}
              >
                Skip to Summary
              </Button>
            )}
            <Button
              variant="ghost"
              size="md"
              icon={<ArrowLeft size={16} />}
              disabled={isClaiming}
              onClick={onBackToPacks}
            >
              Back to Packs
            </Button>
          </div>
        </Card>

        <Card
          size="md"
          className={`tcg-pack-spotlight-stage tcg-pack-spotlight-stage--${phase} tcg-pack-spotlight-stage--${activeDramaTier}`}
        >
          {/* Monochrome studio burst / silver light flash layered behind the 3D stage */}
          {showBurstEffect && (
            <div
              key={`${activeIndex}-${phase}`}
              className={`tcg-pack-spotlight-burst tcg-pack-spotlight-burst--${
                phase === "tearing" || phase === "intro"
                  ? "intro"
                  : activeDramaTier
              }`}
              aria-hidden="true"
            />
          )}

          <div className="tcg-pack-spotlight-canvas-wrap">
            <PackCardCanvas3D
              pack={pack}
              card={activeCardDef}
              effectiveState={activeEffectiveState}
              phase={phase}
              dramaTier={activeDramaTier}
              remainingStackCount={remainingStackCount}
              cardsReady={hasCards}
              cardRenderer={cardRenderer}
              onPhaseComplete={handlePhaseComplete}
              onCardClick={handleFlipCurrent}
              onTearCommitted={handleCommitTear}
            />
          </div>

          {/* Bottom stage HUD: flips between sealed tear prompt, card prompt, and revealed metadata */}
          <div className="tcg-pack-spotlight-hud">
            {phase === "sealed" ? (
              <div className="tcg-pack-spotlight-prompt-bar">
                <span
                  className={
                    tearError
                      ? "tcg-pack-spotlight-error"
                      : "tcg-pack-spotlight-hint"
                  }
                >
                  {tearError ||
                    "Drag across the top seam to tear open, or press Space"}
                </span>
                <Button
                  variant="primary"
                  size="md"
                  icon={<Scissors size={16} />}
                  onClick={handleCommitTear}
                >
                  Tear Open
                </Button>
              </div>
            ) : phase === "tearing" ? (
              <div className="tcg-pack-spotlight-prompt-bar">
                <span className="tcg-pack-spotlight-hint">
                  Tearing open booster pack...
                </span>
              </div>
            ) : phase === "intro" || phase === "dealing" ? (
              <div className="tcg-pack-spotlight-prompt-bar">
                <span className="tcg-pack-spotlight-hint">
                  {phase === "intro"
                    ? "Drawing cards from booster pack..."
                    : `Dealing card ${activeIndex + 1} of ${totalSlotCount}...`}
                </span>
              </div>
            ) : phase === "facedown" ? (
              <div className="tcg-pack-spotlight-prompt-bar">
                <span className="tcg-pack-spotlight-hint">
                  Click the card or press Space to reveal
                </span>
                <Button
                  variant="primary"
                  size="md"
                  icon={<RotateCw size={16} />}
                  onClick={handleFlipCurrent}
                >
                  Flip Card
                </Button>
              </div>
            ) : phase === "flipping" ? (
              <div className="tcg-pack-spotlight-prompt-bar">
                <span className="tcg-pack-spotlight-hint">Revealing...</span>
              </div>
            ) : activePulled && activeCardDef ? (
              <div className="tcg-pack-spotlight-revealed-bar">
                <div className="tcg-pack-spotlight-card-info">
                  <div className="tcg-pack-spotlight-card-title-row">
                    <h3 className="tcg-pack-spotlight-card-name">
                      {activeCardDef.name}
                    </h3>
                    {isActiveHolo && <Sparkles size={15} />}
                  </div>

                  <div className="tcg-pack-pulled-badges">
                    <Badge size="sm">
                      {getRarityLabel(activePulled.rarity, rarities)}
                    </Badge>
                    <Badge
                      size="sm"
                      icon={isActiveHolo ? <Sparkles size={11} /> : undefined}
                    >
                      {formatFinishLabel(activePulled.holoShader)}
                    </Badge>
                    {isActiveHolo && (
                      <Badge size="sm">
                        {formatHoloMaskLabel(
                          normalizeMaskForVariant(
                            activePulled.holoMask ?? "full-face",
                            activePulled.variant,
                          ),
                        )}
                      </Badge>
                    )}
                    {activePulled.variant === "full-art" && (
                      <Badge size="sm" icon={<Frame size={11} />}>
                        Full Art
                      </Badge>
                    )}
                    {activePulled.isNewCard ? (
                      <Badge size="sm" variant="primary">
                        NEW
                      </Badge>
                    ) : (
                      activePulled.isNewFinish && (
                        <Badge size="sm" variant="secondary">
                          NEW FINISH
                        </Badge>
                      )
                    )}
                  </div>
                </div>

                <div className="tcg-pack-spotlight-next-actions">
                  <span className="tcg-pack-spotlight-drag-hint">
                    Drag card to rotate
                  </span>
                  <Button
                    variant="primary"
                    size="md"
                    icon={
                      isLastCard ? <Eye size={16} /> : <ArrowRight size={16} />
                    }
                    onClick={handleAdvanceCurrent}
                    disabled={phase === "exiting"}
                  >
                    {isLastCard ? "View Summary" : "Next Card"}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Pack progress strip */}
        <div
          className="tcg-pack-progress-strip"
          aria-label="Pack reveal progress"
        >
          {Array.from({ length: totalSlotCount }, (_, index) => {
            const pulled = resolvedCards[index];
            const cardDef = pulled ? getCardById(pulled.cardId) : undefined;
            const isRevealed = revealedIndices.has(index);
            const isCurrent = !isPackClosedPhase && index === activeIndex;
            const isHolo = pulled ? pulled.holoShader !== "none" : false;

            return (
              <div
                key={pulled ? `${pulled.cardId}-${index}` : `sealed-${index}`}
                className={`tcg-pack-progress-slot ${
                  isCurrent ? "tcg-pack-progress-slot--active" : ""
                } ${isRevealed ? "tcg-pack-progress-slot--revealed" : ""}`}
              >
                <div className="tcg-pack-progress-slot-top">
                  <span className="tcg-pack-progress-slot-num">
                    #{index + 1}
                  </span>
                  {isRevealed ? (
                    isHolo ? (
                      <Sparkles size={12} />
                    ) : (
                      <Check size={12} />
                    )
                  ) : null}
                </div>
                <span className="tcg-pack-progress-slot-label">
                  {isRevealed && cardDef
                    ? cardDef.name
                    : isPackClosedPhase
                      ? "Sealed"
                      : "Face Down"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Summary grid view (shown after spotlight completes or when reviewing today's pulls)
  return (
    <div className="tcg-pack-reveal">
      <Card size="md" className="tcg-pack-reveal-toolbar">
        <div className="tcg-pack-reveal-summary">
          <div className="tcg-pack-reveal-title-row">
            <h2 className="tcg-pack-reveal-title">{pack.name}</h2>
            <Badge size="sm">
              {resolvedCards.length} / {resolvedCards.length} Revealed
            </Badge>
            {holoCount > 0 && (
              <Badge size="sm" icon={<Sparkles size={12} />}>
                {holoCount} Holo
              </Badge>
            )}
            {fullArtCount > 0 && (
              <Badge size="sm" icon={<Frame size={12} />}>
                {fullArtCount} Full Art
              </Badge>
            )}
          </div>
          <p className="tcg-pack-reveal-subtitle">
            Click any pulled card to inspect it in full 3D, or replay the pack
            opening animation.
          </p>
        </div>

        <div className="tcg-pack-reveal-actions">
          <Button
            variant="secondary"
            size="md"
            icon={<RotateCcw size={16} />}
            onClick={handleReplayOpening}
          >
            Replay Opening
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={<Library size={16} />}
            onClick={onGoToInventory}
          >
            View Inventory
          </Button>
          <Button
            variant="ghost"
            size="md"
            icon={<ArrowLeft size={16} />}
            onClick={onBackToPacks}
          >
            Back to Packs
          </Button>
        </div>
      </Card>

      <div className="tcg-pack-reveal-grid">
        {resolvedCards.map((pulled, index) => {
          const cardDef = getCardById(pulled.cardId);
          if (!cardDef) return null;

          const isHolo = pulled.holoShader !== "none";

          return (
            <div
              key={`${pulled.cardId}-${index}`}
              className={`tcg-pack-slot ${isHolo ? "tcg-pack-slot--holo" : ""}`}
            >
              <Card
                interactive
                size="sm"
                className={`tcg-pack-pulled-card ${isHolo ? "tcg-pack-pulled-card--holo" : ""}`}
                onClick={() => handleInspectPulledCard(pulled)}
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${cardDef.name} in 3D`}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleInspectPulledCard(pulled);
                  }
                }}
              >
                <div className="tcg-pack-pulled-preview">
                  <ScaledCardFace
                    card={cardDef}
                    variant={pulled.variant}
                    holoShader={pulled.holoShader}
                    holoMask={pulled.holoMask}
                    cardRenderer={cardRenderer}
                    size="grid"
                  />
                </div>

                <div className="tcg-pack-pulled-footer">
                  <div className="tcg-pack-pulled-name-row">
                    <span className="tcg-pack-pulled-name">{cardDef.name}</span>
                    {isHolo && <Sparkles size={14} />}
                  </div>

                  <div className="tcg-pack-pulled-badges">
                    <Badge size="sm">
                      {getRarityLabel(pulled.rarity, rarities)}
                    </Badge>
                    <Badge
                      size="sm"
                      icon={isHolo ? <Sparkles size={11} /> : undefined}
                    >
                      {formatFinishLabel(pulled.holoShader)}
                    </Badge>
                    {pulled.variant === "full-art" && (
                      <Badge size="sm" icon={<Frame size={11} />}>
                        Full Art
                      </Badge>
                    )}
                    {pulled.isNewCard ? (
                      <Badge size="sm" variant="primary">
                        NEW
                      </Badge>
                    ) : (
                      pulled.isNewFinish && (
                        <Badge size="sm" variant="secondary">
                          NEW FINISH
                        </Badge>
                      )
                    )}
                  </div>
                </div>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
}
