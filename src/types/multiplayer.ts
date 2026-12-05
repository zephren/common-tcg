import type { ClientEngineState, RawAction } from "@zephren/tcg-engine";

/** Seat identifier used by multiplayer rooms (e.g. `"player1"`, `"player2"`, ...). */
export type RoomSeatId = string;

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
 * Omits seat tokens and seated deck choices so guests cannot counter-pick.
 */
export interface RoomSummary {
  roomId: string;
  status: RoomStatus;
  hostName: string | null;
  playerCount: number;
  minPlayers: number;
  maxPlayers: number;
  isFull: boolean;
}

/**
 * Redacted room snapshot delivered to an authenticated seat over HTTP or SSE (`room_state`).
 */
export interface RoomStateEvent {
  roomId: string;
  status: RoomStatus;
  yourPlayerId: RoomSeatId;
  hostPlayerId: RoomSeatId;
  minPlayers: number;
  maxPlayers: number;
  players: RoomPlayerInfo[];
  gameState: ClientEngineState | null;
}

/**
 * Configuration for seating a server-controlled bot when creating a room.
 */
export interface BotSeatConfig {
  deckId: string;
  playerName?: string;
}

export interface CreateRoomRequest {
  deckId: string;
  playerName?: string;
  isBot?: boolean;
  /** Desired maximum players for this room (clamped/validated against the game's minPlayers..maxPlayers). */
  maxPlayers?: number;
  /** Optional server-controlled bots seated immediately in subsequent seats. */
  bots?: BotSeatConfig[];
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

export interface StartRoomResponse {
  ok: boolean;
  roomState?: RoomStateEvent;
  error?: string;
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
