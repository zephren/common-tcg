import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Search, X } from "lucide-react";
import { Badge, Button, Card, Input } from "@zephren/common/ui";
import type { BaseCollectibleCard } from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  createCardFilterToken,
  getCardFilterSuggestionGroups,
  hasActiveCardFilterBarEntries,
  isCardSortToken,
  type CardFilterSchema,
  type CardFilterState,
  type CardFilterToken,
} from "../../lib/cardFilterEngine";
import "./CardFilterBar.css";

export interface CardFilterBarProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  filters: CardFilterState;
  onChange: (next: CardFilterState) => void;
  /** Optional declarative filter schema override when not supplied by <TcgUiProvider> / <TcgAppProvider>. */
  schema?: CardFilterSchema<TCard>;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  /** Whether to include collectible Art and Holo filter categories (default true). */
  showFinishFilter?: boolean;
  /** Optional trailing controls (e.g., show-unowned toggle in Inventory). */
  trailing?: React.ReactNode;
  className?: string;
}

/**
 * Shared tag-based filter bar for searching and filtering cards.
 * Supports typing to live-filter or autocomplete structured pills driven by
 * `CardFilterSchema` (via prop or enclosing <TcgUiProvider> / <TcgAppProvider>),
 * plus declarative numeric comparison syntax (e.g. "cost>=5").
 */
export function CardFilterBar<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  filters,
  onChange,
  schema,
  searchPlaceholder = "Filter or sort cards (type and select from options)",
  searchAriaLabel = "Filter or sort cards",
  showFinishFilter = true,
  trailing,
  className = "",
}: CardFilterBarProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const resolvedSchema = schema ?? uiCtx?.filterSchema;
  if (!resolvedSchema) {
    throw new Error(
      "CardFilterBar requires a `schema` prop or an enclosing <TcgUiProvider> / <TcgAppProvider> with `filterSchema`.",
    );
  }

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const suggestionGroups = useMemo(
    () =>
      getCardFilterSuggestionGroups(
        filters.query,
        filters.tokens,
        showFinishFilter,
        resolvedSchema,
      ),
    [filters.query, filters.tokens, showFinishFilter, resolvedSchema],
  );

  // Flat list of suggestions aligned with keyboard navigation indices
  const flatSuggestions = useMemo(
    () => suggestionGroups.flatMap((group) => group.items),
    [suggestionGroups],
  );

  // Reset highlighted option whenever the suggestion list changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [filters.query, filters.tokens.length, showFinishFilter, resolvedSchema]);

  // Keep the keyboard-highlighted suggestion scrolled into view
  useEffect(() => {
    if (!isOpen) return;
    const activeEl = optionRefs.current[highlightedIndex];
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, isOpen]);

  // Close the dropdown when clicking outside the filter bar
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideMouseDown);
    };
  }, [isOpen]);

  const handleAddToken = (token: CardFilterToken) => {
    if (filters.tokens.some((existing) => existing.id === token.id)) {
      onChange({ ...filters, query: "" });
      inputRef.current?.focus();
      return;
    }

    onChange({
      tokens: [...filters.tokens, token],
      query: "",
    });
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const handleRemoveToken = (tokenId: string) => {
    onChange({
      ...filters,
      tokens: filters.tokens.filter((token) => token.id !== tokenId),
    });
    inputRef.current?.focus();
  };

  // Flip an active sort pill between ascending and descending order
  const handleToggleSortDirection = (tokenId: string) => {
    onChange({
      ...filters,
      tokens: filters.tokens.map((token) =>
        token.id === tokenId
          ? {
              ...token,
              direction: token.direction === "desc" ? "asc" : "desc",
            }
          : token,
      ),
    });
  };

  const handleClearAll = () => {
    onChange({ tokens: [], query: "" });
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (flatSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % flatSuggestions.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      if (flatSuggestions.length > 0) {
        setHighlightedIndex(
          (prev) =>
            (prev - 1 + flatSuggestions.length) % flatSuggestions.length,
        );
      }
      return;
    }

    if (event.key === "Enter") {
      const selected = isOpen ? flatSuggestions[highlightedIndex] : undefined;
      if (selected) {
        event.preventDefault();
        handleAddToken(selected);
        return;
      }

      const trimmed = filters.query.trim();
      if (trimmed) {
        event.preventDefault();
        handleAddToken(createCardFilterToken("text", "Text", trimmed, trimmed));
      }
      return;
    }

    if (event.key === "Escape") {
      if (isOpen) {
        event.preventDefault();
        setIsOpen(false);
      }
      return;
    }

    if (
      event.key === "Backspace" &&
      filters.query.length === 0 &&
      filters.tokens.length > 0
    ) {
      event.preventDefault();
      onChange({
        ...filters,
        tokens: filters.tokens.slice(0, -1),
      });
    }
  };

  const isActive = hasActiveCardFilterBarEntries(filters);
  let optionCursor = 0;

  return (
    <Card size="sm" className={`tcg-card-filter-bar ${className}`.trim()}>
      <div className="tcg-card-filter-combobox" ref={containerRef}>
        <div
          className={`tcg-card-filter-input-box ${isOpen ? "tcg-card-filter-input-box--focused" : ""}`.trim()}
          onClick={() => {
            inputRef.current?.focus();
            setIsOpen(true);
          }}
        >
          <Search size={14} className="tcg-card-filter-search-icon" />

          <div className="tcg-card-filter-tokens">
            {filters.tokens.map((token) => {
              const isSort = isCardSortToken(token);
              const direction = token.direction ?? "asc";
              const DirectionIcon = direction === "desc" ? ArrowDown : ArrowUp;

              return (
                <Badge
                  key={token.id}
                  size="sm"
                  className={`tcg-card-filter-pill ${isSort ? "tcg-card-filter-pill--sort" : ""}`.trim()}
                >
                  {isSort ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="tcg-card-filter-pill-sort-toggle"
                      title="Click to toggle sort direction"
                      aria-label={`Toggle ${token.categoryLabel}: ${token.label} direction (currently ${direction === "desc" ? "descending" : "ascending"})`}
                      onClick={(event) => {
                        event.stopPropagation();
                        handleToggleSortDirection(token.id);
                      }}
                    >
                      <span className="tcg-card-filter-pill-label">
                        <span className="tcg-card-filter-pill-category">
                          {token.categoryLabel}:
                        </span>
                        <span className="tcg-card-filter-pill-value">
                          {token.label}
                        </span>
                        <DirectionIcon
                          size={11}
                          className="tcg-card-filter-pill-direction"
                        />
                      </span>
                    </Button>
                  ) : (
                    <span className="tcg-card-filter-pill-label">
                      <span className="tcg-card-filter-pill-category">
                        {token.categoryLabel}:
                      </span>
                      <span className="tcg-card-filter-pill-value">
                        {token.label}
                      </span>
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={<X size={11} />}
                    className="tcg-card-filter-pill-remove"
                    aria-label={`Remove ${token.categoryLabel}: ${token.label}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleRemoveToken(token.id);
                    }}
                  />
                </Badge>
              );
            })}

            <Input
              ref={inputRef}
              value={filters.query}
              onFocus={() => setIsOpen(true)}
              onChange={(event) => {
                onChange({ ...filters, query: event.target.value });
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                filters.tokens.length === 0
                  ? searchPlaceholder
                  : "Add filter..."
              }
              aria-label={searchAriaLabel}
              aria-expanded={isOpen}
              aria-autocomplete="list"
              role="combobox"
              className="tcg-card-filter-input"
            />
          </div>

          {isActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<X size={14} />}
              className="tcg-card-filter-clear"
              aria-label="Clear all filters"
              onClick={(event) => {
                event.stopPropagation();
                handleClearAll();
              }}
            />
          )}
        </div>

        {isOpen && flatSuggestions.length > 0 && (
          <Card
            size="sm"
            className="tcg-card-filter-dropdown"
            role="listbox"
            aria-label="Filter suggestions"
          >
            {suggestionGroups.map((group) => (
              <div key={group.category} className="tcg-card-filter-group">
                <div className="tcg-card-filter-group-label">{group.label}</div>
                <div className="tcg-card-filter-group-items">
                  {group.items.map((token) => {
                    const index = optionCursor++;
                    const isHighlighted = index === highlightedIndex;

                    return (
                      <div
                        key={token.id}
                        ref={(el) => {
                          optionRefs.current[index] = el;
                        }}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          role="option"
                          aria-selected={isHighlighted}
                          className={`tcg-card-filter-option ${isHighlighted ? "tcg-card-filter-option--highlighted" : ""}`.trim()}
                          onMouseEnter={() => setHighlightedIndex(index)}
                          onMouseDown={(event) => {
                            // Prevent input blur before selection completes
                            event.preventDefault();
                            handleAddToken(token);
                          }}
                        >
                          <span className="tcg-card-filter-option-content">
                            <span className="tcg-card-filter-option-category">
                              {token.categoryLabel}:
                            </span>
                            <span className="tcg-card-filter-option-value">
                              {token.label}
                            </span>
                            {isCardSortToken(token) &&
                              (token.direction === "desc" ? (
                                <ArrowDown
                                  size={12}
                                  className="tcg-card-filter-option-direction"
                                />
                              ) : (
                                <ArrowUp
                                  size={12}
                                  className="tcg-card-filter-option-direction"
                                />
                              ))}
                          </span>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>

      {trailing && <div className="tcg-card-filter-trailing">{trailing}</div>}
    </Card>
  );
}
