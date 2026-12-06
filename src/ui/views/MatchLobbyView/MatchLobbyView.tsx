import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Bot, LogIn, Plus, Swords, Trash2, User } from "lucide-react";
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

interface BotSeatDraft {
  deckId: string;
  playerName: string;
}

export interface MatchLobbyViewProps {
  /** Optional subtitle displayed inside the "Start a New Match" card header. */
  subtitle?: string;
  /**
   * When true, hides per-player deck selectors for games that use an auto-scaled
   * shared deck while still passing a default starter `deckId` to the backend.
   */
  sharedDeckMode?: boolean;
}

/**
 * Online match creation lobby: pick your deck and optional display name,
 * configure room size (when the game supports >2 players) and optional bot seats,
 * and enter the match room.
 */
export const MatchLobbyView: React.FC<MatchLobbyViewProps> = ({
  subtitle = "Pick a deck to create a private room or start a match against a bot.",
  sharedDeckMode = false,
}) => {
  const navigate = useNavigate();
  const { account } = useAccount();
  const {
    apiClient,
    starterDecks = [],
    defaultMatchDeckIds,
    minPlayers = 2,
    maxPlayers = 2,
    modalService,
    routes,
  } = useTcgApp();

  const resolvedMinPlayers = Math.max(2, minPlayers);
  const resolvedMaxPlayers = Math.max(resolvedMinPlayers, maxPlayers);

  const defaultDeck1Id =
    defaultMatchDeckIds?.[0] ?? starterDecks[0]?.id ?? "";
  const defaultBotDeckId =
    defaultMatchDeckIds?.[1] ??
    starterDecks[1]?.id ??
    starterDecks[0]?.id ??
    "";

  const [playerName, setPlayerName] = useState<string>("");
  const [deckId, setDeckId] = useState<string>(defaultDeck1Id);
  const [isHostBot, setIsHostBot] = useState<boolean>(false);
  const [roomMaxPlayers, setRoomMaxPlayers] =
    useState<number>(resolvedMaxPlayers);
  const [botSeats, setBotSeats] = useState<BotSeatDraft[]>([]);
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

  // Keep bot seat count within roomMaxPlayers - 1 when room size changes
  useEffect(() => {
    const maxBots = Math.max(0, roomMaxPlayers - 1);
    setBotSeats((prev) =>
      prev.length > maxBots ? prev.slice(0, maxBots) : prev,
    );
  }, [roomMaxPlayers]);

  // Reset selected decks back to starters if the user signs out while a custom deck is picked
  useEffect(() => {
    if (selectableDecks.length === 0) return;
    if (!selectableDecks.some((d) => d.id === deckId)) {
      setDeckId(defaultDeck1Id || selectableDecks[0].id);
    }
    const fallbackBotDeck = defaultBotDeckId || selectableDecks[0].id;
    setBotSeats((prev) => {
      let changed = false;
      const next = prev.map((bot) => {
        if (!selectableDecks.some((d) => d.id === bot.deckId)) {
          changed = true;
          return { ...bot, deckId: fallbackBotDeck };
        }
        return bot;
      });
      return changed ? next : prev;
    });
  }, [selectableDecks, deckId, defaultDeck1Id, defaultBotDeckId]);

  const deckOptions = useMemo(
    () =>
      selectableDecks.map((deck) => ({
        value: deck.id,
        label: deck.label,
      })),
    [selectableDecks],
  );

  const playerCountOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    for (let count = resolvedMinPlayers; count <= resolvedMaxPlayers; count += 1) {
      options.push({ value: String(count), label: `${count} Players` });
    }
    return options;
  }, [resolvedMinPlayers, resolvedMaxPlayers]);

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

  const maxBotSeats = Math.max(0, roomMaxPlayers - 1);
  const isTwoPlayerRoom = roomMaxPlayers === 2;
  const hasBotOpponent = botSeats.length > 0;
  const botsFillRoom = 1 + botSeats.length >= roomMaxPlayers;

  const handleToggleSingleBot = (enabled: boolean) => {
    if (enabled) {
      setBotSeats([{ deckId: defaultBotDeckId || deckId, playerName: "" }]);
    } else {
      setBotSeats([]);
    }
  };

  const handleAddBotSeat = () => {
    if (botSeats.length >= maxBotSeats) return;
    setBotSeats((prev) => [
      ...prev,
      { deckId: defaultBotDeckId || deckId, playerName: "" },
    ]);
  };

  const handleUpdateBotSeat = (
    index: number,
    patch: Partial<BotSeatDraft>,
  ) => {
    setBotSeats((prev) =>
      prev.map((seat, idx) => (idx === index ? { ...seat, ...patch } : seat)),
    );
  };

  const handleRemoveBotSeat = (index: number) => {
    setBotSeats((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateRoom = async () => {
    if (isCreating || !apiClient) return;
    setIsCreating(true);
    setErrorMessage("");

    try {
      const botsPayload = botSeats.map((bot) => ({
        deckId: bot.deckId,
        playerName: bot.playerName.trim() || undefined,
      }));
      const response = await apiClient.createRoom({
        deckId,
        playerName: playerName.trim() || undefined,
        isBot: isHostBot,
        maxPlayers: roomMaxPlayers,
        ...(botsPayload.length > 0 ? { bots: botsPayload } : {}),
      });
      apiClient.saveRoomSession(response.roomId, {
        playerId: response.playerId,
        playerToken: response.playerToken,
      });

      // When bots fill the room immediately, chain startRoom so the match begins in one click
      if (botsFillRoom) {
        await apiClient.startRoom(response.roomId, response.playerToken);
      }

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

  const createButtonLabel = botsFillRoom
    ? isHostBot
      ? "Watch Bot Match"
      : "Start Match vs Bot"
    : "Create Match Room";

  const headerDescription =
    resolvedMaxPlayers > 2
      ? `Create a private ${resolvedMinPlayers}–${resolvedMaxPlayers} player match room, add bots, or watch an AI test match unfold.`
      : "Create a private 2-player match room, play against a bot, or watch a bot-vs-bot test match unfold.";

  return (
    <div className="tcg-lobby-view">
      <PageHeader
        className="tcg-view-header"
        icon={<Swords size={20} />}
        title="Online Match"
        description={headerDescription}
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

            {resolvedMaxPlayers > resolvedMinPlayers && (
              <Select
                label="Room Size"
                value={String(roomMaxPlayers)}
                options={playerCountOptions}
                onValueChange={(value) => setRoomMaxPlayers(Number(value))}
              />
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

            {!sharedDeckMode && (
              <>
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
              </>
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
            {isTwoPlayerRoom ? (
              <>
                <Toggle
                  id="tcg-bot-opponent-toggle"
                  label="Add Bot Opponent (Player 2)"
                  icon={<Bot size={14} />}
                  description="Seat a bot as Player 2 to start immediately without an invite link."
                  checked={hasBotOpponent}
                  onChange={handleToggleSingleBot}
                />

                {hasBotOpponent && botSeats[0] && (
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
                        value={botSeats[0].playerName}
                        onChange={(e) =>
                          handleUpdateBotSeat(0, { playerName: e.target.value })
                        }
                      />
                    </div>

                    {!sharedDeckMode && (
                      <>
                        <Select
                          label="Player 2 Bot Deck"
                          value={botSeats[0].deckId}
                          options={deckOptions}
                          onValueChange={(value) =>
                            handleUpdateBotSeat(0, { deckId: value })
                          }
                        />

                        {(() => {
                          const botDeck = selectableDecks.find(
                            (deck) => deck.id === botSeats[0].deckId,
                          );
                          return botDeck?.description ? (
                            <div className="tcg-lobby-deck-desc">
                              {botDeck.description}
                            </div>
                          ) : null;
                        })()}
                      </>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div className="tcg-lobby-bot-list-header">
                  <span className="tcg-lobby-field-label">
                    Bot Players ({botSeats.length}/{maxBotSeats})
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Bot size={14} />}
                    disabled={botSeats.length >= maxBotSeats}
                    onClick={handleAddBotSeat}
                  >
                    Add Bot
                  </Button>
                </div>

                {botSeats.map((bot, index) => (
                  <div key={index} className="tcg-lobby-bot-seat">
                    <div className="tcg-lobby-bot-seat-header">
                      <span>Player {index + 2} (Bot)</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 size={14} />}
                        onClick={() => handleRemoveBotSeat(index)}
                      >
                        Remove
                      </Button>
                    </div>

                    <div className="tcg-lobby-field">
                      <label
                        htmlFor={`tcg-bot-name-${index}`}
                        className="tcg-lobby-field-label"
                      >
                        Bot Name (optional)
                      </label>
                      <Input
                        id={`tcg-bot-name-${index}`}
                        placeholder={`Bot ${index + 2}`}
                        maxLength={24}
                        value={bot.playerName}
                        onChange={(e) =>
                          handleUpdateBotSeat(index, {
                            playerName: e.target.value,
                          })
                        }
                      />
                    </div>

                    {!sharedDeckMode && (
                      <Select
                        label={`Player ${index + 2} Bot Deck`}
                        value={bot.deckId}
                        options={deckOptions}
                        onValueChange={(value) =>
                          handleUpdateBotSeat(index, { deckId: value })
                        }
                      />
                    )}
                  </div>
                ))}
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
