import type {
  AccountProfile,
  AccountSessionResponse,
  ActionResponse,
  BoosterPackCategory,
  BoosterPacksResponse,
  ChangePasswordRequest,
  CreateDeckRequest,
  CreateRoomRequest,
  CreateRoomResponse,
  CustomDeck,
  DeckResponse,
  DecksListResponse,
  InventoryResponse,
  JoinRoomRequest,
  JoinRoomResponse,
  LoginAccountRequest,
  MatchAction,
  OpenPackRequest,
  OpenPackResponse,
  RegisterAccountRequest,
  RematchResponse,
  RoomSeatId,
  RoomStateEvent,
  RoomSummary,
  StartRoomResponse,
  UpdateDeckRequest,
  UpdateUsernameRequest,
} from "../types";

export interface TcgApiClientOptions {
  /** Base backend URL (e.g. "http://localhost:4000"). Trailing slashes are stripped. */
  baseUrl?: string;
  /** Session storage key prefix used to persist active match room seat tokens. */
  sessionStoragePrefix?: string;
}

export interface StoredRoomSession {
  playerId: RoomSeatId;
  playerToken: string;
}

/**
 * Error thrown by the TCG API client when a backend request returns a non-2xx status.
 */
export class TcgApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "TcgApiError";
    this.status = status;
  }
}

/**
 * Typed HTTP + session-storage client interface for TCG accounts, rooms, packs, inventory, and decks.
 */
export interface TcgApiClient<
  TFaction extends string = string,
  TRarity extends string = string,
  TCategory extends string = BoosterPackCategory,
  TDeckFaction extends string = TFaction,
> {
  getRoomSession: (roomId: string) => StoredRoomSession | null;
  saveRoomSession: (roomId: string, session: StoredRoomSession) => void;
  clearRoomSession: (roomId: string) => void;
  getCurrentAccount: () => Promise<AccountSessionResponse>;
  registerAccount: (payload: RegisterAccountRequest) => Promise<AccountProfile>;
  loginAccount: (payload: LoginAccountRequest) => Promise<AccountProfile>;
  logoutAccount: () => Promise<{ ok: boolean }>;
  updateAccountUsername: (
    payload: UpdateUsernameRequest,
  ) => Promise<AccountProfile>;
  changeAccountPassword: (
    payload: ChangePasswordRequest,
  ) => Promise<{ ok: boolean }>;
  createRoom: (payload: CreateRoomRequest) => Promise<CreateRoomResponse>;
  getRoomSummary: (roomId: string) => Promise<RoomSummary>;
  joinRoom: (
    roomId: string,
    payload: JoinRoomRequest,
  ) => Promise<JoinRoomResponse>;
  startRoom: (
    roomId: string,
    playerToken: string,
  ) => Promise<StartRoomResponse>;
  getRoomState: (roomId: string, playerToken: string) => Promise<RoomStateEvent>;
  submitRoomAction: (
    roomId: string,
    playerToken: string,
    action: MatchAction,
  ) => Promise<ActionResponse>;
  requestRematch: (
    roomId: string,
    playerToken: string,
  ) => Promise<RematchResponse>;
  getRoomEventsUrl: (roomId: string) => string;
  getBoosterPacks: () => Promise<
    BoosterPacksResponse<TFaction, TRarity, TCategory>
  >;
  openDailyBoosterPack: (
    payload: OpenPackRequest,
  ) => Promise<OpenPackResponse<TRarity>>;
  getPlayerInventory: () => Promise<InventoryResponse>;
  getPlayerDecks: () => Promise<CustomDeck<TDeckFaction>[]>;
  getPlayerDeck: (deckId: string) => Promise<CustomDeck<TDeckFaction>>;
  createPlayerDeck: (
    payload: CreateDeckRequest,
  ) => Promise<CustomDeck<TDeckFaction>>;
  updatePlayerDeck: (
    deckId: string,
    payload: UpdateDeckRequest,
  ) => Promise<CustomDeck<TDeckFaction>>;
  duplicatePlayerDeck: (deckId: string) => Promise<CustomDeck<TDeckFaction>>;
  cloneStarterDeck: (
    starterDeckId: string,
  ) => Promise<CustomDeck<TDeckFaction>>;
  deletePlayerDeck: (deckId: string) => Promise<{ ok: boolean }>;
}

/**
 * Creates a configured TCG API client bound to a backend base URL and room session storage prefix.
 */
export function createTcgApiClient<
  TFaction extends string = string,
  TRarity extends string = string,
  TCategory extends string = BoosterPackCategory,
  TDeckFaction extends string = TFaction,
>(
  options: TcgApiClientOptions = {},
): TcgApiClient<TFaction, TRarity, TCategory, TDeckFaction> {
  const apiBase = (options.baseUrl ?? "").replace(/\/+$/, "");
  const sessionStoragePrefix =
    options.sessionStoragePrefix ?? "tcg_room_session:";

  const getRoomSession = (roomId: string): StoredRoomSession | null => {
    try {
      const raw = window.sessionStorage.getItem(
        `${sessionStoragePrefix}${roomId}`,
      );
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredRoomSession>;
      if (
        typeof parsed.playerId === "string" &&
        parsed.playerId.length > 0 &&
        typeof parsed.playerToken === "string" &&
        parsed.playerToken.length > 0
      ) {
        return { playerId: parsed.playerId, playerToken: parsed.playerToken };
      }
      return null;
    } catch {
      return null;
    }
  };

  const saveRoomSession = (roomId: string, session: StoredRoomSession): void => {
    try {
      window.sessionStorage.setItem(
        `${sessionStoragePrefix}${roomId}`,
        JSON.stringify(session),
      );
    } catch {
      // Ignore storage quota or private browsing errors
    }
  };

  const clearRoomSession = (roomId: string): void => {
    try {
      window.sessionStorage.removeItem(`${sessionStoragePrefix}${roomId}`);
    } catch {
      // Ignore storage cleanup errors
    }
  };

  const requestJson = async <T>(
    path: string,
    init?: RequestInit,
  ): Promise<T> => {
    const response = await fetch(`${apiBase}${path}`, {
      credentials: "include",
      ...init,
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    if (!response.ok) {
      throw new TcgApiError(
        body.error ?? `Request failed with HTTP ${response.status}`,
        response.status,
      );
    }

    return body as T;
  };

  return {
    getRoomSession,
    saveRoomSession,
    clearRoomSession,

    getCurrentAccount: () =>
      requestJson<AccountSessionResponse>("/api/auth/me"),

    registerAccount: async (payload) => {
      const response = await requestJson<{ account: AccountProfile }>(
        "/api/auth/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      return response.account;
    },

    loginAccount: async (payload) => {
      const response = await requestJson<{ account: AccountProfile }>(
        "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      return response.account;
    },

    logoutAccount: () =>
      requestJson<{ ok: boolean }>("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),

    updateAccountUsername: async (payload) => {
      const response = await requestJson<{ account: AccountProfile }>(
        "/api/auth/username",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      return response.account;
    },

    changeAccountPassword: (payload) =>
      requestJson<{ ok: boolean }>("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),

    createRoom: (payload) =>
      requestJson<CreateRoomResponse>("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),

    getRoomSummary: (roomId) =>
      requestJson<RoomSummary>(`/api/rooms/${encodeURIComponent(roomId)}`),

    joinRoom: (roomId, payload) =>
      requestJson<JoinRoomResponse>(
        `/api/rooms/${encodeURIComponent(roomId)}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      ),

    startRoom: (roomId, playerToken) =>
      requestJson<StartRoomResponse>(
        `/api/rooms/${encodeURIComponent(roomId)}/start`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Player-Token": playerToken,
          },
          body: JSON.stringify({}),
        },
      ),

    getRoomState: (roomId, playerToken) =>
      requestJson<RoomStateEvent>(
        `/api/rooms/${encodeURIComponent(roomId)}/state`,
        {
          headers: { "X-Player-Token": playerToken },
        },
      ),

    submitRoomAction: (roomId, playerToken, action) =>
      requestJson<ActionResponse>(
        `/api/rooms/${encodeURIComponent(roomId)}/actions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Player-Token": playerToken,
          },
          body: JSON.stringify(action),
        },
      ),

    requestRematch: (roomId, playerToken) =>
      requestJson<RematchResponse>(
        `/api/rooms/${encodeURIComponent(roomId)}/rematch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Player-Token": playerToken,
          },
          body: JSON.stringify({}),
        },
      ),

    getRoomEventsUrl: (roomId) =>
      `${apiBase}/api/rooms/${encodeURIComponent(roomId)}/events`,

    getBoosterPacks: () =>
      requestJson<BoosterPacksResponse<TFaction, TRarity, TCategory>>(
        "/api/packs",
      ),

    openDailyBoosterPack: (payload) =>
      requestJson<OpenPackResponse<TRarity>>("/api/packs/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),

    getPlayerInventory: () =>
      requestJson<InventoryResponse>("/api/inventory"),

    getPlayerDecks: async () => {
      const response =
        await requestJson<DecksListResponse<TDeckFaction>>("/api/decks");
      return response.decks;
    },

    getPlayerDeck: async (deckId) => {
      const response = await requestJson<DeckResponse<TDeckFaction>>(
        `/api/decks/${encodeURIComponent(deckId)}`,
      );
      return response.deck;
    },

    createPlayerDeck: async (payload) => {
      const response = await requestJson<DeckResponse<TDeckFaction>>(
        "/api/decks",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      return response.deck;
    },

    updatePlayerDeck: async (deckId, payload) => {
      const response = await requestJson<DeckResponse<TDeckFaction>>(
        `/api/decks/${encodeURIComponent(deckId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      return response.deck;
    },

    duplicatePlayerDeck: async (deckId) => {
      const response = await requestJson<DeckResponse<TDeckFaction>>(
        `/api/decks/${encodeURIComponent(deckId)}/duplicate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      return response.deck;
    },

    cloneStarterDeck: async (starterDeckId) => {
      const response = await requestJson<DeckResponse<TDeckFaction>>(
        "/api/decks/clone-starter",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ starterDeckId }),
        },
      );
      return response.deck;
    },

    deletePlayerDeck: (deckId) =>
      requestJson<{ ok: boolean }>(
        `/api/decks/${encodeURIComponent(deckId)}`,
        {
          method: "DELETE",
        },
      ),
  };
}
