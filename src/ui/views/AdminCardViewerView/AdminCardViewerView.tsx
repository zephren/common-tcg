import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button, Select, Slider, Toggle } from "@zephren/common/ui";
import {
  CARD_VARIANT_OPTIONS,
  type BaseCollectibleCard,
  type CardVariant,
} from "../../../types/card";
import {
  HOLO_MASK_OPTIONS,
  HOLO_SHADERS,
  HOLO_SHADER_LIST,
} from "../../../shaders";
import {
  getCardDefaultState,
  normalizeMaskForVariant,
  type EffectiveCardState,
  type HoloMaskMode,
  type HoloShaderId,
} from "../../types/cardViewer";
import { CardViewer3D } from "../../components/CardViewer3D/CardViewer3D";
import "./AdminCardViewerView.css";

export interface AdminCardViewerViewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
}

/**
 * Admin 3D card inspector view pairing the interactive <CardViewer3D /> stage
 * with a dedicated Live Overrides column for testing variants and holo shaders.
 */
export function AdminCardViewerView<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({ card }: AdminCardViewerViewProps<TCard>): React.ReactElement {
  const [overrideState, setOverrideState] = useState<EffectiveCardState | null>(
    null,
  );
  const [autoFloat, setAutoFloat] = useState<boolean>(false);

  // Clear live overrides whenever the inspected card changes
  useEffect(() => {
    setOverrideState(null);
  }, [card.id]);

  const defaultState = useMemo(() => getCardDefaultState(), []);
  const effectiveState = overrideState ?? defaultState;
  const hasOverrides = overrideState !== null;

  const shaderSelectOptions = useMemo(
    () =>
      HOLO_SHADER_LIST.map((shader) => ({
        value: shader.id,
        label: shader.name,
      })),
    [],
  );

  // Full-art cards have no separate art window, so omit "art-only" from the mask dropdown
  const maskSelectOptions =
    effectiveState.variant === "full-art"
      ? HOLO_MASK_OPTIONS.filter((option) => option.value !== "art-only")
      : HOLO_MASK_OPTIONS;

  const activeShader = HOLO_SHADER_LIST.find(
    (shader) => shader.id === effectiveState.shaderId,
  );

  const handleChangeVariant = (variant: CardVariant) => {
    setOverrideState({
      ...effectiveState,
      variant,
      mask: normalizeMaskForVariant(effectiveState.mask, variant),
    });
  };

  const handleChangeShader = (shaderId: HoloShaderId) => {
    const shaderConfig = HOLO_SHADERS[shaderId];
    const nextIntensity =
      shaderId === "none"
        ? 0
        : effectiveState.intensity > 0
          ? effectiveState.intensity
          : shaderConfig.defaultIntensity;
    const rawMask =
      shaderId === "none" ? effectiveState.mask : shaderConfig.defaultMask;

    setOverrideState({
      ...effectiveState,
      shaderId,
      mask: normalizeMaskForVariant(rawMask, effectiveState.variant),
      intensity: nextIntensity,
    });
  };

  const handleChangeMask = (mask: HoloMaskMode) => {
    setOverrideState({
      ...effectiveState,
      mask: normalizeMaskForVariant(mask, effectiveState.variant),
    });
  };

  const handleChangeIntensity = (intensity: number) => {
    setOverrideState({
      ...effectiveState,
      intensity,
    });
  };

  return (
    <div className="admin-viewer-view">
      <CardViewer3D
        card={card}
        effectiveState={effectiveState}
        autoFloat={autoFloat}
      />

      <aside className="admin-viewer-overrides" aria-label="Live Overrides">
        <header className="admin-viewer-overrides-header">
          <span className="admin-viewer-overrides-title">
            <SlidersHorizontal size={14} />
            Live Overrides
          </span>
          {hasOverrides && (
            <Button
              variant="ghost"
              size="md"
              icon={<RotateCcw size={14} />}
              onClick={() => setOverrideState(null)}
            >
              Reset
            </Button>
          )}
        </header>

        <div className="admin-viewer-overrides-body">
          <Select
            label="Card Layout Variant"
            value={effectiveState.variant}
            options={CARD_VARIANT_OPTIONS}
            onValueChange={(val) => handleChangeVariant(val as CardVariant)}
          />

          <Select
            label="Holo Shader"
            value={effectiveState.shaderId}
            options={shaderSelectOptions}
            hint={activeShader?.description}
            onValueChange={(val) => handleChangeShader(val as HoloShaderId)}
          />

          <Select
            label="Holo Mask Region"
            value={effectiveState.mask}
            options={maskSelectOptions}
            disabled={effectiveState.shaderId === "none"}
            onValueChange={(val) => handleChangeMask(val as HoloMaskMode)}
          />

          <Slider
            label="Holo Intensity"
            value={effectiveState.intensity}
            min={0}
            max={1.5}
            step={0.05}
            formatValue={(val) => `${Math.round(val * 100)}%`}
            onChange={handleChangeIntensity}
          />

          <Toggle
            label="Idle Float Motion"
            description="Subtle 3D hover motion when resting"
            checked={autoFloat}
            onChange={setAutoFloat}
          />
        </div>
      </aside>
    </div>
  );
}
