import React, { useEffect, useMemo, useState } from "react";
import { Eye, Layers } from "lucide-react";
import { Badge, Button, Card, EmptyState, Modal } from "@zephren/common/ui";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../../types/card";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import { ScaledCardFace } from "../ScaledCardFace/ScaledCardFace";
import "./CardInspectModal.css";

/**
 * Recursive node describing a card inside a stack (e.g., Structure -> Garrisoned Unit -> Equipment).
 */
export interface CardStackNode<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  id: string;
  card: TCard;
  /** Optional art layout variant override for this physical card copy. */
  variant?: CardVariant;
  /** Optional holo shader override for this physical card copy. */
  holoShader?: HoloShaderId;
  /** Optional holo mask override for this physical card copy. */
  holoMask?: CardHoloMaskMode;
  /** Role of this card inside the stack (e.g. "Structure", "Garrisoned Unit", "Attached Equipment"). */
  roleLabel: string;
  /** Live stats, readiness, or match status pills for this specific card. */
  badges?: string[];
  /** Optional interactive action button label (e.g. "Select Unit", "Fight Skirmish"). */
  actionLabel?: string;
  /** Optional action callback invoked when clicking the node's action button. */
  onAction?: () => void;
  /** Nested cards attached to or sheltered inside this card. */
  children?: CardStackNode<TCard>[];
}

export interface CardInspectContext<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Optional location or state subtitle (e.g., "Player 1 • Frontline 2"). */
  subtitle?: string;
  /** Optional art layout variant override for single-card inspection. */
  variant?: CardVariant;
  /** Optional holo shader override for single-card inspection. */
  holoShader?: HoloShaderId;
  /** Optional holo mask override for single-card inspection. */
  holoMask?: CardHoloMaskMode;
  /** Optional live board stat pills for single-card inspection. */
  badges?: string[];
  /** Heading shown above the left-hand stack tree when inspecting a multi-card stack or pile. */
  stackTitle?: string;
  /** Hierarchical stack or pile entries. When >1 total cards exist, renders a 2-pane stack explorer. */
  stackNodes?: CardStackNode<TCard>[];
  /** Optional node ID to select initially inside the stack explorer. */
  initialSelectedNodeId?: string;
  /** Optional message shown if inspecting an empty pile (such as an empty Graveyard). */
  emptyMessage?: string;
}

export interface CardInspectModalProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card?: TCard;
  context?: CardInspectContext<TCard>;
  /** Optional CardRendererAdapter override; defaults to `<TcgUiProvider>`. */
  cardRenderer?: CardRendererAdapter<TCard>;
  close: () => void;
}

/** Flattens a tree of CardStackNode items into an ordered lookup list. */
function flattenStackNodes<TCard extends BaseCollectibleCard>(
  nodes: CardStackNode<TCard>[],
): CardStackNode<TCard>[] {
  const result: CardStackNode<TCard>[] = [];
  const visit = (list: CardStackNode<TCard>[]) => {
    for (const node of list) {
      result.push(node);
      if (node.children && node.children.length > 0) {
        visit(node.children);
      }
    }
  };
  visit(nodes);
  return result;
}

/**
 * Modal for inspecting a card, a nested card stack (Structure -> Units -> Equipment),
 * or a pile (Graveyard) up close from the 3D play area.
 */
export const CardInspectModal: React.FC<CardInspectModalProps> = ({
  card,
  context,
  cardRenderer,
  close,
}) => {
  const stackNodes = context?.stackNodes;
  const flatNodes = useMemo(
    () => (stackNodes ? flattenStackNodes(stackNodes) : []),
    [stackNodes],
  );

  const isStackView = flatNodes.length > 1;
  const fallbackNodeId = flatNodes[0]?.id ?? "";

  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    context?.initialSelectedNodeId ?? fallbackNodeId,
  );

  useEffect(() => {
    setSelectedNodeId(context?.initialSelectedNodeId ?? fallbackNodeId);
  }, [context?.initialSelectedNodeId, fallbackNodeId]);

  const activeNode =
    flatNodes.find((n) => n.id === selectedNodeId) ?? flatNodes[0];

  const previewCard = activeNode?.card ?? card;
  const previewVariant = activeNode?.variant ?? context?.variant;
  const previewHoloShader = activeNode?.holoShader ?? context?.holoShader;
  const previewHoloMask = activeNode?.holoMask ?? context?.holoMask;
  const previewBadges = activeNode?.badges ?? context?.badges ?? [];

  if (!previewCard) {
    return (
      <Modal
        isOpen
        onClose={close}
        title={context?.stackTitle ?? "Card Details"}
        subtitle={context?.subtitle}
        icon={<Layers size={18} />}
        maxWidth="420px"
      >
        <EmptyState
          icon={<Layers size={28} />}
          title={context?.emptyMessage ?? "No cards to inspect."}
        />
      </Modal>
    );
  }

  /** Recursively renders nested stack hierarchy nodes with grayscale guide rails. */
  const renderTreeNodes = (nodes: CardStackNode[], depth = 0) =>
    nodes.map((node) => {
      const isActive = activeNode?.id === node.id;
      const hasChildren = Boolean(node.children && node.children.length > 0);
      return (
        <div key={node.id} className="tcg-inspect-tree-branch">
          <Card
            interactive
            size="sm"
            className={`tcg-inspect-tree-node ${
              isActive ? "tcg-inspect-tree-node--active" : ""
            }`}
            onClick={() => setSelectedNodeId(node.id)}
          >
            <div className="tcg-inspect-tree-thumb">
              <ScaledCardFace
                card={node.card}
                variant={node.variant}
                holoShader={node.holoShader}
                holoMask={node.holoMask}
                cardRenderer={cardRenderer}
                size="xs"
              />
            </div>
            <div className="tcg-inspect-tree-meta">
              <div className="tcg-inspect-tree-top">
                <Badge size="sm">{node.roleLabel}</Badge>
                {depth > 0 && (
                  <span className="tcg-inspect-tree-depth">Nested</span>
                )}
              </div>
              <span className="tcg-inspect-tree-name">{node.card.name}</span>
              {node.badges && node.badges.length > 0 && (
                <div className="tcg-inspect-tree-badges">
                  {node.badges.map((label, idx) => (
                    <Badge key={`${node.id}-b-${idx}`} size="sm">
                      {label}
                    </Badge>
                  ))}
                </div>
              )}
              {node.actionLabel && node.onAction && (
                <div className="tcg-inspect-tree-action">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      node.onAction?.();
                      close();
                    }}
                  >
                    {node.actionLabel}
                  </Button>
                </div>
              )}
            </div>
          </Card>

          {hasChildren && node.children && (
            <div className="tcg-inspect-tree-children">
              {renderTreeNodes(node.children, depth + 1)}
            </div>
          )}
        </div>
      );
    });

  return (
    <Modal
      isOpen
      onClose={close}
      title={
        isStackView
          ? (context?.stackTitle ?? previewCard.name)
          : previewCard.name
      }
      subtitle={context?.subtitle}
      icon={isStackView ? <Layers size={18} /> : <Eye size={18} />}
      maxWidth={isStackView ? "900px" : "460px"}
    >
      {isStackView && stackNodes ? (
        <div className="tcg-inspect-stack-layout">
          <div className="tcg-inspect-stack-tree">
            <span className="tcg-inspect-stack-heading">
              {context?.stackTitle ?? "Stack Hierarchy"} ({flatNodes.length}{" "}
              Cards)
            </span>
            <div className="tcg-inspect-tree-list">
              {renderTreeNodes(stackNodes)}
            </div>
          </div>

          <div className="tcg-inspect-stack-preview">
            {activeNode && (
              <div className="tcg-inspect-preview-header">
                <Badge size="sm">{activeNode.roleLabel}</Badge>
                <span className="tcg-inspect-preview-title">
                  {previewCard.name}
                </span>
              </div>
            )}
            <div className="tcg-inspect-modal-card-wrap">
              <ScaledCardFace
                card={previewCard}
                variant={previewVariant}
                holoShader={previewHoloShader}
                holoMask={previewHoloMask}
                cardRenderer={cardRenderer}
                size="lg"
              />
            </div>
            {previewBadges.length > 0 && (
              <div className="tcg-inspect-modal-badges">
                {previewBadges.map((label, idx) => (
                  <Badge key={`preview-${idx}`} size="sm">
                    {label}
                  </Badge>
                ))}
              </div>
            )}
            {activeNode?.actionLabel && activeNode.onAction && (
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  activeNode.onAction?.();
                  close();
                }}
              >
                {activeNode.actionLabel}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="tcg-inspect-modal-body">
          <div className="tcg-inspect-modal-card-wrap">
            <ScaledCardFace
              card={previewCard}
              variant={previewVariant}
              holoShader={previewHoloShader}
              holoMask={previewHoloMask}
              cardRenderer={cardRenderer}
              size="lg"
            />
          </div>

          {previewBadges.length > 0 && (
            <div className="tcg-inspect-modal-badges">
              {previewBadges.map((label, idx) => (
                <Badge key={`single-${idx}`} size="sm">
                  {label}
                </Badge>
              ))}
            </div>
          )}

          {activeNode?.actionLabel && activeNode.onAction && (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                activeNode.onAction?.();
                close();
              }}
            >
              {activeNode.actionLabel}
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
};
