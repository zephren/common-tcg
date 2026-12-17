import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button, Dropdown, Slider, Toggle } from "@zephren/common/ui";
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
  DEFAULT_FLOAT_MOTION_CONFIG,
  FLOAT_MOTION_PRESETS,
  findMatchingFloatMotionPreset,
  getCardDefaultState,
  normalizeMaskForVariant,
  type EffectiveCardState,
  type FloatMotionConfig,
  type FloatMotionPresetId,
  type HoloMaskMode,
  type HoloShaderId,
} from "../../types/cardViewer";
import { CardViewer3D } from "../../components/CardViewer3D/CardViewer3D";
import "./AdminCardViewerView.css";

interface FloatMotionSliderDescriptor {
  key: keyof FloatMotionConfig;
  label: string;
}

// Config-driven list of idle float motion intensity sliders
const FLOAT_MOTION_SLIDERS: FloatMotionSliderDescriptor[] = [
  { key: "tiltHorizontal", label: "Left / Right Tilt" },
  { key: "tiltVertical", label: "Up / Down Tilt" },
  { key: "floatDistance", label: "Up / Down Float Distance" },
];

type FloatPresetSelection = FloatMotionPresetId | "custom";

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
  const [floatMotion, setFloatMotion] = useState<FloatMotionConfig>(
    DEFAULT_FLOAT_MOTION_CONFIG,
  );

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

  // Derive the active float motion preset (or "custom" when sliders diverge from presets)
  const activeFloatPreset = useMemo(
    () => findMatchingFloatMotionPreset(floatMotion),
    [floatMotion],
  );
  const floatPresetValue: FloatPresetSelection =
    activeFloatPreset?.id ?? "custom";
  const floatPresetOptions = useMemo(() => {
    const baseOptions: Array<{
      value: FloatPresetSelection;
      label: string;
      description?: string;
    }> = FLOAT_MOTION_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      description: preset.description,
    }));
    if (!activeFloatPreset) {
      baseOptions.unshift({
        value: "custom",
        label: "Custom",
        description: "Manually adjusted float intensities",
      });
    }
    return baseOptions;
  }, [activeFloatPreset]);

  const handleSelectFloatPreset = (presetId: FloatPresetSelection) => {
    const preset = FLOAT_MOTION_PRESETS.find((item) => item.id === presetId);
    if (preset) {
      setFloatMotion({ ...preset.config });
    }
  };

  const handleChangeFloatAxis = (
    axis: keyof FloatMotionConfig,
    value: number,
  ) => {
    setFloatMotion((prev) => ({
      ...prev,
      [axis]: value,
    }));
  };

  const handleChangeVariant = (variant: CardVariant) => {
    setOverrideState({
      ...effectiveState,
      variant,
      mask: normalizeMaskForVariant(effectiveState.mask, variant),
    });
  };

  const handleChangeShader = (shaderId: HoloShaderId) => {
    const shaderConfig = HOLO_SHADERS[shaderId];

    // Preserve the current variant and mask while resetting intensity to the shader's default
    setOverrideState({
      ...effectiveState,
      shaderId,
      intensity: shaderConfig.defaultIntensity,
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
        floatMotion={floatMotion}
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
          <Dropdown
            label="Card Layout Variant"
            value={effectiveState.variant}
            options={CARD_VARIANT_OPTIONS}
            onChange={handleChangeVariant}
          />

          <Dropdown
            label="Holo Shader"
            value={effectiveState.shaderId}
            options={shaderSelectOptions}
            hint={activeShader?.description}
            onChange={handleChangeShader}
          />

          <Dropdown
            label="Holo Mask Region"
            value={effectiveState.mask}
            options={maskSelectOptions}
            disabled={effectiveState.shaderId === "none"}
            onChange={handleChangeMask}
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

          {autoFloat && (
            <div className="admin-viewer-float-controls">
              <Dropdown
                label="Float Motion Preset"
                value={floatPresetValue}
                options={floatPresetOptions}
                hint={activeFloatPreset?.description}
                onChange={handleSelectFloatPreset}
              />

              {FLOAT_MOTION_SLIDERS.map((slider) => (
                <Slider
                  key={slider.key}
                  label={slider.label}
                  value={floatMotion[slider.key]}
                  min={0}
                  max={5}
                  step={0.1}
                  formatValue={(val) => `${Math.round(val * 100)}%`}
                  onChange={(val) => handleChangeFloatAxis(slider.key, val)}
                />
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
