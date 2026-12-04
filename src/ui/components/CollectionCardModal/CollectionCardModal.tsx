import React, { useMemo, useState } from "react";
import { Frame, Layers, Sparkles } from "lucide-react";
import { Badge, Modal, Tabs, type TabItem } from "@zephren/common/ui";
import { HOLO_SHADERS } from "../../../shaders";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  FactionDescriptor,
  HoloShaderId,
  RarityDescriptor,
} from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  formatCopyFinishLabel,
  formatFinishLabel,
  formatHoloMaskLabel,
  getFactionLabel,
  getRarityLabel,
} from "../../lib/collectionHelpers";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import {
  normalizeMaskForVariant,
  type EffectiveCardState,
} from "../../types/cardViewer";
import { CardViewer3D } from "../CardViewer3D/CardViewer3D";
import "./CollectionCardModal.css";

export interface OwnedFinishOption {
  shaderId: HoloShaderId;
  holoMask?: CardHoloMaskMode;
  variant: CardVariant;
  quantity: number;
}

export interface CollectionCardModalProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  finishes: OwnedFinishOption[];
  initialFinish?: HoloShaderId;
  initialMask?: CardHoloMaskMode;
  initialVariant?: CardVariant;
  isUnowned?: boolean;
  /** Optional descriptor & renderer overrides; default to `<TcgUiProvider>`. */
  factions?: readonly FactionDescriptor[];
  rarities?: readonly RarityDescriptor[];
  cardRenderer?: CardRendererAdapter<TCard>;
  close: () => void;
}

function toOptionKey(
  shaderId: HoloShaderId,
  variant: CardVariant,
  holoMask: CardHoloMaskMode = "full-face",
): string {
  return `${shaderId}::${holoMask}::${variant}`;
}

/**
 * Interactive 3D inspection modal for viewing a collected (or catalog) card
 * and switching across owned holo/matte and standard/full-art finishes.
 */
export const CollectionCardModal: React.FC<CollectionCardModalProps> = ({
  card,
  finishes,
  initialFinish,
  initialMask,
  initialVariant,
  isUnowned = false,
  factions: factionsProp,
  rarities: raritiesProp,
  cardRenderer,
  close,
}) => {
  const uiCtx = useOptionalTcgUi();
  const factions = factionsProp ?? uiCtx?.factions;
  const rarities = raritiesProp ?? uiCtx?.rarities;

  const defaultOptionKey = useMemo<string>(() => {
    if (initialFinish && initialVariant && initialMask) {
      const exact = finishes.find(
        (f) =>
          f.shaderId === initialFinish &&
          f.variant === initialVariant &&
          (f.holoMask ?? "full-face") === initialMask,
      );
      if (exact) return toOptionKey(exact.shaderId, exact.variant, exact.holoMask);
    }
    if (initialFinish && initialVariant) {
      const exact = finishes.find(
        (f) => f.shaderId === initialFinish && f.variant === initialVariant,
      );
      if (exact) return toOptionKey(exact.shaderId, exact.variant, exact.holoMask);
    }
    if (initialFinish) {
      const byShader = finishes.find((f) => f.shaderId === initialFinish);
      if (byShader) {
        return toOptionKey(byShader.shaderId, byShader.variant, byShader.holoMask);
      }
    }
    const first = finishes[0];
    return first
      ? toOptionKey(first.shaderId, first.variant, first.holoMask)
      : toOptionKey("none", "standard");
  }, [finishes, initialFinish, initialMask, initialVariant]);

  const [selectedKey, setSelectedKey] = useState<string>(defaultOptionKey);

  const activeEntry =
    finishes.find(
      (f) => toOptionKey(f.shaderId, f.variant, f.holoMask) === selectedKey,
    ) ?? finishes[0];
  const selectedShader: HoloShaderId = activeEntry?.shaderId ?? "none";
  const selectedVariant: CardVariant = activeEntry?.variant ?? "standard";
  const selectedMask: CardHoloMaskMode = normalizeMaskForVariant(
    activeEntry?.holoMask ??
      (selectedShader !== "none"
        ? HOLO_SHADERS[selectedShader].defaultMask
        : "full-face"),
    selectedVariant,
  );

  const effectiveState = useMemo<EffectiveCardState>(() => {
    if (selectedShader === "none") {
      return {
        variant: selectedVariant,
        shaderId: "none",
        mask: "full-face",
        intensity: 0,
      };
    }

    const shader = HOLO_SHADERS[selectedShader];
    return {
      variant: selectedVariant,
      shaderId: selectedShader,
      mask: selectedMask,
      intensity: shader.defaultIntensity,
    };
  }, [selectedMask, selectedShader, selectedVariant]);

  const finishTabs = useMemo<TabItem[]>(
    () =>
      finishes.map((finish) => ({
        id: toOptionKey(finish.shaderId, finish.variant, finish.holoMask),
        label: formatCopyFinishLabel(
          finish.shaderId,
          finish.variant,
          finish.holoMask,
        ),
        icon:
          finish.shaderId !== "none" ? (
            <Sparkles size={13} />
          ) : finish.variant === "full-art" ? (
            <Frame size={13} />
          ) : undefined,
        badge: isUnowned ? undefined : `x${finish.quantity}`,
      })),
    [finishes, isUnowned],
  );

  const factionLabel = getFactionLabel(card.faction, factions);
  const rarityLabel = getRarityLabel(card.rarity, rarities);
  const subtitle = `${factionLabel} • ${rarityLabel}`;

  return (
    <Modal
      isOpen
      onClose={close}
      title={card.name}
      subtitle={subtitle}
      icon={<Layers size={18} />}
      maxWidth="760px"
    >
      <div className="tcg-collection-modal">
        <div className="tcg-collection-modal-top">
          <div className="tcg-collection-modal-badges">
            <Badge size="sm">{factionLabel}</Badge>
            <Badge size="sm">{rarityLabel}</Badge>
            <Badge size="sm">{formatFinishLabel(selectedShader)}</Badge>
            {selectedShader !== "none" && (
              <Badge size="sm">{formatHoloMaskLabel(selectedMask)}</Badge>
            )}
            {selectedVariant === "full-art" && (
              <Badge size="sm" icon={<Frame size={11} />}>
                Full Art
              </Badge>
            )}
            {isUnowned ? (
              <Badge size="sm">Unowned Preview</Badge>
            ) : (
              activeEntry && (
                <Badge size="sm">Owned: x{activeEntry.quantity}</Badge>
              )
            )}
          </div>

          {finishes.length > 1 && (
            <Tabs
              tabs={finishTabs}
              activeTab={selectedKey}
              onTabChange={setSelectedKey}
              wrapMode="wrap"
              aria-label="Owned card finishes"
            />
          )}
        </div>

        <div className="tcg-collection-modal-stage">
          <CardViewer3D
            card={card}
            effectiveState={effectiveState}
            cardRenderer={cardRenderer}
            showHud
          />
        </div>
      </div>
    </Modal>
  );
};
