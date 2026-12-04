import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  CheckCircle2,
  Copy,
  Edit3,
  Frame,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingOverlay,
  PageHeader,
} from "@zephren/common/ui";
import type {
  CustomDeck,
  DeckDefinition,
  DeckValidationRules,
} from "../../../types/deck";
import { useAccount } from "../../context/AccountContext";
import { useTcgApp } from "../../context/TcgAppContext";
import { getFactionLabel } from "../../lib/collectionHelpers";
import { AccountRequiredGate } from "../../components/AccountRequiredGate/AccountRequiredGate";
import "./DecksView.css";

function formatDeckSizeTarget(rules?: DeckValidationRules<string, any>): string {
  if (!rules) return "40";
  if (typeof rules.deckSize === "number") {
    return String(rules.deckSize);
  }
  return `${rules.deckSize.minSize}-${rules.deckSize.maxSize}`;
}

/**
 * Player decks overview: create, edit, duplicate, or delete custom decks,
 * and clone starter decks using copies currently owned in inventory.
 */
export const DecksView: React.FC = () => {
  const navigate = useNavigate();
  const { account, isLoading: isAccountLoading } = useAccount();
  const {
    apiClient,
    starterDecks = [],
    deckRules,
    factions,
    routes,
  } = useTcgApp();

  const [decks, setDecks] = useState<CustomDeck[]>([]);
  const [isLoadingDecks, setIsLoadingDecks] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const deckSizeLabel = formatDeckSizeTarget(deckRules);
  const getDeckBuilderRoute = (deckId: string) =>
    routes?.deckBuilder ? routes.deckBuilder(deckId) : `/decks/${deckId}`;

  const loadDecks = useCallback(async () => {
    if (!apiClient) {
      setErrorMessage("TCG API client is not configured.");
      setIsLoadingDecks(false);
      return;
    }
    setIsLoadingDecks(true);
    setErrorMessage("");
    try {
      const list = await apiClient.getPlayerDecks();
      setDecks(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load decks.",
      );
    } finally {
      setIsLoadingDecks(false);
    }
  }, [apiClient]);

  useEffect(() => {
    if (isAccountLoading) return;
    if (!account) {
      setDecks([]);
      setIsLoadingDecks(false);
      return;
    }
    void loadDecks();
  }, [account?.id, isAccountLoading, loadDecks]);

  const handleCreateDeck = async () => {
    if (busyId || !apiClient) return;
    setBusyId("create");
    setErrorMessage("");
    try {
      const created = await apiClient.createPlayerDeck({
        name: "Untitled Deck",
        description: "",
        cards: [],
      });
      navigate(getDeckBuilderRoute(created.id));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to create deck.",
      );
      setBusyId(null);
    }
  };

  const handleDuplicateDeck = async (deckId: string) => {
    if (busyId || !apiClient) return;
    setBusyId(deckId);
    setErrorMessage("");
    try {
      const duplicated = await apiClient.duplicatePlayerDeck(deckId);
      setDecks((prev) => [duplicated, ...prev]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to duplicate deck.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDeck = async (deckId: string) => {
    if (busyId || !apiClient) return;
    setBusyId(deckId);
    setErrorMessage("");
    try {
      await apiClient.deletePlayerDeck(deckId);
      setDecks((prev) => prev.filter((deck) => deck.id !== deckId));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete deck.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCloneStarter = async (starter: DeckDefinition) => {
    if (busyId || !apiClient) return;
    setBusyId(starter.id);
    setErrorMessage("");
    try {
      const cloned = await apiClient.cloneStarterDeck(starter.id);
      navigate(getDeckBuilderRoute(cloned.id));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to clone starter deck.",
      );
      setBusyId(null);
    }
  };

  if (isAccountLoading) {
    return (
      <div className="tcg-decks-view">
        <div className="tcg-decks-loading">
          <LoadingOverlay
            fullScreen={false}
            title="Loading account..."
            subtitle="Checking your player session."
          />
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="tcg-decks-view">
        <PageHeader
          className="tcg-view-header"
          icon={<Layers size={20} />}
          title="Decks"
          description={`Build custom ${deckSizeLabel}-card decks from cards you own in your collection.`}
        />
        <AccountRequiredGate
          icon={<Layers size={24} />}
          title="Sign in to Build Decks"
          description="Custom decks are built from your owned inventory and saved to your player account. Sign in or create an account to start building."
        />
      </div>
    );
  }

  return (
    <div className="tcg-decks-view">
      <PageHeader
        className="tcg-view-header"
        icon={<Layers size={20} />}
        title="Decks"
        description={`Build custom ${deckSizeLabel}-card decks from your owned collection. Complete, valid decks are selectable in Online Matches.`}
        actions={
          <Button
            variant="primary"
            size="md"
            icon={<Plus size={16} />}
            loading={busyId === "create"}
            disabled={busyId !== null}
            onClick={() => void handleCreateDeck()}
          >
            New Deck
          </Button>
        }
      />

      <div className="tcg-decks-content">
        {errorMessage && (
          <div className="tcg-decks-error" role="alert">
            {errorMessage}
          </div>
        )}

        <section className="tcg-decks-section">
          <div className="tcg-decks-section-header">
            <h2 className="tcg-decks-section-title">Your Custom Decks</h2>
            <Badge size="sm">{decks.length} Saved</Badge>
          </div>

          {isLoadingDecks ? (
            <div className="tcg-decks-loading">
              <LoadingOverlay
                fullScreen={false}
                title="Loading decks..."
                subtitle="Fetching your saved custom decks."
              />
            </div>
          ) : decks.length === 0 ? (
            <EmptyState
              icon={<Layers size={32} />}
              title="No Custom Decks Yet"
              description="Create a blank deck or clone a starter deck using the cards you currently own."
              actions={
                <Button
                  variant="primary"
                  size="md"
                  icon={<Plus size={16} />}
                  onClick={() => void handleCreateDeck()}
                >
                  Create Your First Deck
                </Button>
              }
            />
          ) : (
            <div className="tcg-decks-grid">
              {decks.map((deck) => {
                const holoCount = deck.cards.filter(
                  (slot) => slot.holoShader !== "none",
                ).length;
                const fullArtCount = deck.cards.filter(
                  (slot) => slot.variant === "full-art",
                ).length;
                const isBusy = busyId === deck.id;

                return (
                  <Card key={deck.id} size="md" className="tcg-deck-card">
                    <div className="tcg-deck-card-top">
                      <div className="tcg-deck-card-title-row">
                        <h3 className="tcg-deck-card-name">{deck.name}</h3>
                        <Badge
                          size="sm"
                          variant={
                            deck.validation.valid ? "primary" : "default"
                          }
                        >
                          {deck.validation.valid ? (
                            <>
                              <CheckCircle2 size={11} /> Ready
                            </>
                          ) : (
                            "Draft"
                          )}
                        </Badge>
                      </div>

                      <div className="tcg-deck-card-badges">
                        <Badge size="sm">
                          {deck.cards.length} / {deckSizeLabel} Cards
                        </Badge>
                        {deck.factions.map((faction) => (
                          <Badge key={faction} size="sm">
                            {getFactionLabel(faction, factions)}
                          </Badge>
                        ))}
                        {holoCount > 0 && (
                          <Badge size="sm">
                            <Sparkles size={11} /> {holoCount} Holo
                          </Badge>
                        )}
                        {fullArtCount > 0 && (
                          <Badge size="sm">
                            <Frame size={11} /> {fullArtCount} Full Art
                          </Badge>
                        )}
                      </div>

                      {deck.description && (
                        <p className="tcg-deck-card-description">
                          {deck.description}
                        </p>
                      )}
                    </div>

                    <div className="tcg-deck-card-actions">
                      <Button
                        variant="primary"
                        size="md"
                        icon={<Edit3 size={14} />}
                        disabled={busyId !== null}
                        onClick={() => navigate(getDeckBuilderRoute(deck.id))}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        icon={<Copy size={14} />}
                        loading={isBusy}
                        disabled={busyId !== null}
                        onClick={() => void handleDuplicateDeck(deck.id)}
                      >
                        Duplicate
                      </Button>
                      <Button
                        variant="ghost"
                        size="md"
                        icon={<Trash2 size={14} />}
                        disabled={busyId !== null}
                        onClick={() => void handleDeleteDeck(deck.id)}
                        aria-label={`Delete ${deck.name}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {starterDecks.length > 0 && (
          <section className="tcg-decks-section">
            <div className="tcg-decks-section-header">
              <h2 className="tcg-decks-section-title">Starter Decks</h2>
              <span className="tcg-decks-section-hint">
                Always free to play in matches. Clone to start a custom deck
                with the copies you own.
              </span>
            </div>

            <div className="tcg-decks-grid">
              {starterDecks.map((starter) => (
                <Card key={starter.id} size="md" className="tcg-deck-card">
                  <div className="tcg-deck-card-top">
                    <div className="tcg-deck-card-title-row">
                      <h3 className="tcg-deck-card-name">{starter.name}</h3>
                      <Badge size="sm">Starter</Badge>
                    </div>
                    <div className="tcg-deck-card-badges">
                      <Badge size="sm">{deckSizeLabel} Cards</Badge>
                      {starter.factions.map((faction) => (
                        <Badge key={faction} size="sm">
                          {getFactionLabel(faction, factions)}
                        </Badge>
                      ))}
                    </div>
                    <p className="tcg-deck-card-description">
                      {starter.description}
                    </p>
                  </div>

                  <div className="tcg-deck-card-actions">
                    <Button
                      variant="secondary"
                      size="md"
                      icon={<Copy size={14} />}
                      loading={busyId === starter.id}
                      disabled={busyId !== null}
                      onClick={() => void handleCloneStarter(starter)}
                    >
                      Clone Owned Copies
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
