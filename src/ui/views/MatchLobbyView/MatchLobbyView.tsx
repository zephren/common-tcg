import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Bot, LogIn, Plus, Swords, User } from "lucide-react";
import {
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  Toggle,
} from "@zephren/common/ui";
import type { CustomDeck } from "../../../types/deck";
import { useAccount } from "../../context/AccountContext";
import { useTcgApp } from "../../context/TcgAppContext";
import { AuthModal } from "../../components/AuthModal/AuthModal";
import "./MatchLobbyView.css";

interface SelectableDeck {
  id: string;
  label: string;
  description: string;
}

export interface MatchLobbyViewProps {
  /** Optional subtitle displayed inside the "Start a New Match" card header. */
  subtitle?: string;
}

/**
 * Online match creation lobby: pick your deck and optional display name,
 * optionally hand control to a bot or add a bot opponent to watch or playtest,
 * and enter the match room.
 */
export const MatchLobbyView: React.FC<MatchLobbyViewProps> = ({
  subtitle = "Pick a deck to create a private room or start a match against a bot.",
}) => {
  const navigate = useNavigate();
  const { account } = useAccount();
  const {
    apiClient,
    starterDecks = [],
    defaultMatchDeckIds,
    modalService,
    routes,
  } = useTcgApp();

  const defaultDeck1Id =
    defaultMatchDeckIds?.[0] ?? starterDecks[0]?.id ?? "";
  const defaultDeck2Id =
    defaultMatchDeckIds?.[1] ??
    starterDecks[1]?.id ??
    starterDecks[0]?.id ??
    "";

  const [playerName, setPlayerName] = useState<string>("");
  const [deckId, setDeckId] = useState<string>(defaultDeck1Id);
  const [isHostBot, setIsHostBot] = useState<boolean>(false);
  const [hasBotOpponent, setHasBotOpponent] = useState<boolean>(false);
  const [botOpponentName, setBotOpponentName] = useState<string>("");
  const [botOpponentDeckId, setBotOpponentDeckId] =
    useState<string>(defaultDeck2Id);
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>([]);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Load the signed-in player's valid custom decks for lobby selection
  useEffect(() => {
    if (!account || !apiClient) {
      setCustomDecks([]);
      return;
    }
    let cancelled = false;
    void apiClient
      .getPlayerDecks()
      .then((decks) => {
        if (!cancelled) {
          setCustomDecks(decks.filter((deck) => deck.validation.valid));
        }
      })
      .catch(() => {
        if (!cancelled) setCustomDecks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [account?.id, apiClient]);

  const selectableDecks = useMemo<SelectableDeck[]>(() => {
    const starters = starterDecks.map((deck) => ({
      id: deck.id,
      label: `${deck.name} (Starter)`,
      description: deck.description,
    }));
    const customs = customDecks.map((deck) => ({
      id: deck.id,
      label: `${deck.name} (Custom)`,
      description: deck.description || "Custom constructed deck.",
    }));
    return [...customs, ...starters];
  }, [starterDecks, customDecks]);

  // Reset selected deck back to a starter if the user signs out while a custom deck is picked
  useEffect(() => {
    if (
      selectableDecks.length > 0 &&
      !selectableDecks.some((d) => d.id === deckId)
    ) {
      setDeckId(defaultDeck1Id || selectableDecks[0].id);
    }
    if (
      selectableDecks.length > 0 &&
      !selectableDecks.some((d) => d.id === botOpponentDeckId)
    ) {
      setBotOpponentDeckId(defaultDeck2Id || selectableDecks[0].id);
    }
  }, [
    selectableDecks,
    deckId,
    botOpponentDeckId,
    defaultDeck1Id,
    defaultDeck2Id,
  ]);

  const deckOptions = useMemo(
    () =>
      selectableDecks.map((deck) => ({
        value: deck.id,
        label: deck.label,
      })),
    [selectableDecks],
  );

  const selectedDeck = useMemo(
    () =>
      selectableDecks.find((deck) => deck.id === deckId) ??
      selectableDecks[0] ?? {
        id: defaultDeck1Id,
        label: "",
        description: "",
      },
    [selectableDecks, deckId, defaultDeck1Id],
  );

  const selectedBotDeck = useMemo(
    () =>
      selectableDecks.find((deck) => deck.id === botOpponentDeckId) ??
      selectableDecks[0] ?? {
        id: defaultDeck2Id,
        label: "",
        description: "",
      },
    [selectableDecks, botOpponentDeckId, defaultDeck2Id],
  );

  const handleCreateRoom = async () => {
    if (isCreating || !apiClient) return;
    setIsCreating(true);
    setErrorMessage("");

    try {
      const response = await apiClient.createRoom({
        deckId,
        playerName: playerName.trim() || undefined,
        isBot: isHostBot,
        ...(hasBotOpponent
          ? {
              botOpponent: {
                deckId: botOpponentDeckId,
                playerName: botOpponentName.trim() || undefined,
              },
            }
          : {}),
      });
      apiClient.saveRoomSession(response.roomId, {
        playerId: response.playerId,
        playerToken: response.playerToken,
      });
      const matchPath = routes?.match
        ? routes.match(response.roomId)
        : `/play/${response.roomId}`;
      navigate(matchPath);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to create match room.",
      );
      setIsCreating(false);
    }
  };

  const createButtonLabel = hasBotOpponent
    ? isHostBot
      ? "Watch Bot Match"
      : "Start Match vs Bot"
    : "Create Match Room";

  return (
    <div className="tcg-lobby-view">
      <PageHeader
        className="tcg-view-header"
        icon={<Swords size={20} />}
        title="Online Match"
        description="Create a private 2-player match room, play against a bot, or watch a bot-vs-bot test match unfold."
      />

      <div className="tcg-lobby-content">
        <Card size="lg" className="tcg-lobby-card">
          <div className="tcg-lobby-card-header">
            <h2 className="tcg-lobby-card-title">Start a New Match</h2>
            {subtitle && <p className="tcg-lobby-card-subtitle">{subtitle}</p>}
          </div>

          <div className="tcg-lobby-section">
            {!isHostBot && (
              <div className="tcg-lobby-account-bar">
                {account ? (
                  <span className="tcg-lobby-account-status">
                    <User size={14} />
                    <span>
                      Signed in as <strong>{account.username}</strong> (leave
                      name blank to use account username)
                    </span>
                  </span>
                ) : (
                  <>
                    <span className="tcg-lobby-account-status">
                      <User size={14} />
                      <span>Playing as guest</span>
                    </span>
                    {modalService && (
                      <Button
                        variant="ghost"
                        size="md"
                        icon={<LogIn size={14} />}
                        onClick={() =>
                          modalService.open(AuthModal, { initialMode: "login" })
                        }
                      >
                        Sign In
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="tcg-lobby-field">
              <label htmlFor="tcg-host-name" className="tcg-lobby-field-label">
                Display Name (optional)
              </label>
              <Input
                id="tcg-host-name"
                placeholder={
                  isHostBot ? "Bot 1" : (account?.username ?? "Player 1")
                }
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
            </div>

            <Select
              label="Player 1 Deck"
              value={deckId}
              options={deckOptions}
              onValueChange={setDeckId}
            />

            {selectedDeck.description && (
              <div className="tcg-lobby-deck-desc">
                {selectedDeck.description}
              </div>
            )}

            <Toggle
              id="tcg-host-bot-toggle"
              label="Controlled by Bot"
              icon={<Bot size={14} />}
              description="Let the AI play Player 1 automatically so you can watch."
              checked={isHostBot}
              onChange={setIsHostBot}
            />
          </div>

          <div className="tcg-lobby-divider" />

          <div className="tcg-lobby-section">
            <Toggle
              id="tcg-bot-opponent-toggle"
              label="Add Bot Opponent (Player 2)"
              icon={<Bot size={14} />}
              description="Seat a bot as Player 2 to start immediately without an invite link."
              checked={hasBotOpponent}
              onChange={setHasBotOpponent}
            />

            {hasBotOpponent && (
              <>
                <div className="tcg-lobby-field">
                  <label
                    htmlFor="tcg-bot-opponent-name"
                    className="tcg-lobby-field-label"
                  >
                    Bot Opponent Name (optional)
                  </label>
                  <Input
                    id="tcg-bot-opponent-name"
                    placeholder="Bot 2"
                    maxLength={24}
                    value={botOpponentName}
                    onChange={(e) => setBotOpponentName(e.target.value)}
                  />
                </div>

                <Select
                  label="Player 2 Bot Deck"
                  value={botOpponentDeckId}
                  options={deckOptions}
                  onValueChange={setBotOpponentDeckId}
                />

                {selectedBotDeck.description && (
                  <div className="tcg-lobby-deck-desc">
                    {selectedBotDeck.description}
                  </div>
                )}
              </>
            )}
          </div>

          {errorMessage && (
            <div className="tcg-lobby-error">{errorMessage}</div>
          )}

          <div className="tcg-lobby-actions">
            <Button
              variant="primary"
              size="md"
              icon={<Plus size={16} />}
              loading={isCreating}
              onClick={handleCreateRoom}
            >
              {createButtonLabel}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};
