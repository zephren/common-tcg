import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { TcgApiClient } from "../../api/tcgApiClient";
import type { AccountProfile } from "../../types/account";
import { useOptionalTcgApp } from "./TcgAppContext";

export interface AccountContextValue {
  account: AccountProfile | null;
  isLoading: boolean;
  /** Active API client used for auth mutations inside AuthModal / AccountModal. */
  apiClient: TcgApiClient;
  setAccount: (account: AccountProfile | null) => void;
  refreshAccount: () => Promise<AccountProfile | null>;
  logout: () => Promise<void>;
}

export interface AccountProviderProps {
  /** Optional API client override; defaults to the `apiClient` from `<TcgAppProvider>`. */
  apiClient?: TcgApiClient;
  children: React.ReactNode;
}

const AccountContext = createContext<AccountContextValue | null>(null);

/**
 * Provides reactive player account state across views and modalService-rendered modals,
 * backed by an injected `TcgApiClient`.
 */
export const AccountProvider: React.FC<AccountProviderProps> = ({
  apiClient: apiClientProp,
  children,
}) => {
  const appCtx = useOptionalTcgApp();
  const apiClient = apiClientProp ?? appCtx?.apiClient;

  if (!apiClient) {
    throw new Error(
      "AccountProvider requires an `apiClient` prop or an enclosing <TcgAppProvider> with `apiClient` configured.",
    );
  }

  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshAccount = useCallback(async (): Promise<AccountProfile | null> => {
    try {
      const response = await apiClient.getCurrentAccount();
      setAccount(response.account);
      return response.account;
    } catch {
      // Keep guest mode functional even if the backend is offline during local card viewing
      setAccount(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  const logout = useCallback(async () => {
    try {
      await apiClient.logoutAccount();
    } finally {
      setAccount(null);
    }
  }, [apiClient]);

  const value = useMemo<AccountContextValue>(
    () => ({
      account,
      isLoading,
      apiClient,
      setAccount,
      refreshAccount,
      logout,
    }),
    [account, isLoading, apiClient, refreshAccount, logout],
  );

  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
};

/**
 * Reads the active player account context.
 */
export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) {
    throw new Error("useAccount must be used within an AccountProvider.");
  }
  return ctx;
}
