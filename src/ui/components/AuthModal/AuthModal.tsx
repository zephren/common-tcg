import React, { useState } from "react";
import { Lock, LogIn, User, UserPlus } from "lucide-react";
import { Button, Input, Modal, Tabs, type TabItem } from "@zephren/common/ui";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_REGEX,
} from "../../../types/account";
import { useAccount } from "../../context/AccountContext";
import "./AuthModal.css";

export type AuthModalMode = "login" | "register";

export interface AuthModalProps {
  initialMode?: AuthModalMode;
  close: () => void;
}

const AUTH_TABS: TabItem[] = [
  { id: "login", label: "Sign In", icon: <LogIn size={14} /> },
  { id: "register", label: "Create Account", icon: <UserPlus size={14} /> },
];

/**
 * Modal for signing into an existing TCG account or creating a new one.
 * Opened via the shared modalService.
 */
export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = "login",
  close,
}) => {
  const { apiClient, setAccount } = useAccount();
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleModeChange = (nextTab: string) => {
    setMode(nextTab === "register" ? "register" : "login");
    setErrorMessage("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedUsername = username.trim();

    if (mode === "register") {
      if (!USERNAME_REGEX.test(trimmedUsername)) {
        setErrorMessage(
          `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters (letters, numbers, _, or -).`,
        );
        return;
      }
      if (
        password.length < PASSWORD_MIN_LENGTH ||
        password.length > PASSWORD_MAX_LENGTH
      ) {
        setErrorMessage(
          `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords do not match.");
        return;
      }
    } else if (!trimmedUsername || !password) {
      setErrorMessage("Enter your username and password.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const account =
        mode === "register"
          ? await apiClient.registerAccount({
              username: trimmedUsername,
              password,
            })
          : await apiClient.loginAccount({
              username: trimmedUsername,
              password,
            });
      setAccount(account);
      close();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRegister = mode === "register";

  return (
    <Modal
      isOpen
      onClose={close}
      title={isRegister ? "Create Account" : "Sign In"}
      subtitle="Save your player identity for future packs, collections, and custom decks."
      icon={isRegister ? <UserPlus size={18} /> : <LogIn size={18} />}
      maxWidth="440px"
    >
      <div className="tcg-auth-modal">
        <Tabs
          tabs={AUTH_TABS}
          activeTab={mode}
          onTabChange={handleModeChange}
          aria-label="Account authentication mode"
        />

        <form className="tcg-auth-form" onSubmit={handleSubmit}>
          <div className="tcg-auth-field">
            <label htmlFor="tcg-auth-username" className="tcg-auth-label">
              Username
            </label>
            <Input
              id="tcg-auth-username"
              icon={<User size={15} />}
              placeholder="Enter username"
              autoComplete="username"
              maxLength={USERNAME_MAX_LENGTH}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              hint={
                isRegister
                  ? `${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} chars: letters, numbers, _, -`
                  : undefined
              }
              autoFocus
            />
          </div>

          <div className="tcg-auth-field">
            <label htmlFor="tcg-auth-password" className="tcg-auth-label">
              Password
            </label>
            <Input
              id="tcg-auth-password"
              type="password"
              icon={<Lock size={15} />}
              placeholder="Enter password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              maxLength={PASSWORD_MAX_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint={
                isRegister
                  ? `At least ${PASSWORD_MIN_LENGTH} characters`
                  : undefined
              }
            />
          </div>

          {isRegister && (
            <div className="tcg-auth-field">
              <label
                htmlFor="tcg-auth-confirm-password"
                className="tcg-auth-label"
              >
                Confirm Password
              </label>
              <Input
                id="tcg-auth-confirm-password"
                type="password"
                icon={<Lock size={15} />}
                placeholder="Re-enter password"
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          )}

          {errorMessage && (
            <div className="tcg-auth-error" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="tcg-auth-actions">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={close}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              icon={isRegister ? <UserPlus size={16} /> : <LogIn size={16} />}
              loading={isSubmitting}
            >
              {isRegister ? "Create Account" : "Sign In"}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
