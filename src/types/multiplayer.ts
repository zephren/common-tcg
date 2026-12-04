import type { ClientEngineState, RawAction } from "@zephren/tcg-engine";

/** Fixed 2-player seat identifier used by multiplayer rooms. */
export type RoomSeatId = "player1" | "player2";

/**
 * Player-initiated match action payload sent to the authoritative server.
 * Seat identity is derived server-side from the player's room token, and
 * per-action payload schemas are validated by the compiled `@zephren/tcg-engine` plugins.
 */
export type MatchAction = RawAction;

export type RoomStatus = "waiting" | "playing" | "finished";

export interface RoomPlayerInfo {
  playerId: RoomSeatId;
  name: string;
  deckId: string;
  connected: boolean;
  isBot: boolean;
  accountId?: number | null;
}

/**
 * Public unauthenticated room metadata shown before a guest joins.
 * Omits seat tokens and the host's deck choice so the guest cannot counter-pick.
 */
export interface RoomSummary {
  roomId: string;
  status: RoomStatus;
  hostName: string | null;
  isFull: boolean;
}

/**
 * Redacted room snapshot delivered to an authenticated seat over HTTP or SSE (`room_state`).
 */
export interface RoomStateEvent {
  roomId: string;
  status: RoomStatus;
  yourPlayerId: RoomSeatId;
  players: Record<RoomSeatId, RoomPlayerInfo | null>;
  gameState: ClientEngineState | null;
}

/**
 * Configuration for automatically seating a server-controlled bot as Player 2.
 */
export interface BotOpponentConfig {
  deckId: string;
  playerName?: string;
}

export interface CreateRoomRequest {
  deckId: string;
  playerName?: string;
  isBot?: boolean;
  /** Optional immediate bot opponent seated as player2 so the match starts right away. */
  botOpponent?: BotOpponentConfig;
}

export interface CreateRoomResponse {
  roomId: string;
  playerId: RoomSeatId;
  playerToken: string;
  roomState: RoomStateEvent;
}

export interface JoinRoomRequest {
  deckId: string;
  playerName?: string;
  isBot?: boolean;
}

export interface JoinRoomResponse {
  roomId: string;
  playerId: RoomSeatId;
  playerToken: string;
  roomState: RoomStateEvent;
}

export interface ActionResponse {
  ok: boolean;
  roomState?: RoomStateEvent;
  error?: string;
}

export interface RematchResponse {
  ok: boolean;
  roomState?: RoomStateEvent;
  error?: string;
}
