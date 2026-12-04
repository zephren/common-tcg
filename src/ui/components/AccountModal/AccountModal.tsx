import React, { useState } from "react";
import { Check, KeyRound, Lock, LogOut, User } from "lucide-react";
import {
  Badge,
  Button,
  Input,
  Modal,
  Tabs,
  type TabItem,
} from "@zephren/common/ui";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_REGEX,
} from "../../../types/account";
import { useAccount } from "../../context/AccountContext";
import "./AccountModal.css";

export interface AccountModalProps {
  close: () => void;
}

type AccountTabId = "profile" | "password";

const ACCOUNT_TABS: TabItem[] = [
  { id: "profile", label: "Profile", icon: <User size={14} /> },
  { id: "password", label: "Password", icon: <KeyRound size={14} /> },
];

function formatMemberDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Modal for managing the signed-in player's username, password, and session.
 * Opened via the shared modalService.
 */
export const AccountModal: React.FC<AccountModalProps> = ({ close }) => {
  const { account, apiClient, setAccount, logout } = useAccount();
  const [activeTab, setActiveTab] = useState<AccountTabId>("profile");

  const [usernameInput, setUsernameInput] = useState<string>(
    account?.username ?? "",
  );
  const [profileError, setProfileError] = useState<string>("");
  const [profileSuccess, setProfileSuccess] = useState<string>("");
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  const [currentPassword, setCurrentPassword] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [passwordError, setPasswordError] = useState<string>("");
  const [passwordSuccess, setPasswordSuccess] = useState<string>("");
  const [isSavingPassword, setIsSavingPassword] = useState<boolean>(false);

  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);

  if (!account) {
    return null;
  }

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId === "password" ? "password" : "profile");
    setProfileError("");
    setProfileSuccess("");
    setPasswordError("");
    setPasswordSuccess("");
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;

    const trimmed = usernameInput.trim();
    if (!USERNAME_REGEX.test(trimmed)) {
      setProfileError(
        `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters (letters, numbers, _, or -).`,
      );
      setProfileSuccess("");
      return;
    }

    if (trimmed === account.username) {
      setProfileError("");
      setProfileSuccess("Username is unchanged.");
      return;
    }

    setIsSavingProfile(true);
    setProfileError("");
    setProfileSuccess("");

    try {
      const updated = await apiClient.updateAccountUsername({
        username: trimmed,
      });
      setAccount(updated);
      setUsernameInput(updated.username);
      setProfileSuccess("Username updated.");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to update username.",
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPassword) return;

    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      setPasswordSuccess("");
      return;
    }
    if (
      newPassword.length < PASSWORD_MIN_LENGTH ||
      newPassword.length > PASSWORD_MAX_LENGTH
    ) {
      setPasswordError(
        `New password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
      );
      setPasswordSuccess("");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      setPasswordSuccess("");
      return;
    }

    setIsSavingPassword(true);
    setPasswordError("");
    setPasswordSuccess("");

    try {
      await apiClient.changeAccountPassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated.");
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Failed to update password.",
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
      close();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={close}
      title="Account Settings"
      subtitle={`Signed in as ${account.username}`}
      icon={<User size={18} />}
      maxWidth="460px"
      footer={
        <div className="tcg-account-modal-footer">
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={<LogOut size={16} />}
            loading={isLoggingOut}
            onClick={handleLogout}
          >
            Sign Out
          </Button>
          <Button type="button" variant="ghost" size="md" onClick={close}>
            Close
          </Button>
        </div>
      }
    >
      <div className="tcg-account-modal">
        <Tabs
          tabs={ACCOUNT_TABS}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          aria-label="Account settings sections"
        />

        {activeTab === "profile" ? (
          <form className="tcg-account-form" onSubmit={handleSaveUsername}>
            <div className="tcg-account-summary">
              <div className="tcg-account-summary-row">
                <span className="tcg-account-summary-label">Player ID</span>
                <Badge size="sm">#{account.id}</Badge>
              </div>
              <div className="tcg-account-summary-row">
                <span className="tcg-account-summary-label">Member Since</span>
                <span className="tcg-account-summary-value">
                  {formatMemberDate(account.createdAt)}
                </span>
              </div>
            </div>

            <div className="tcg-account-field">
              <label htmlFor="tcg-account-username" className="tcg-account-label">
                Username
              </label>
              <Input
                id="tcg-account-username"
                icon={<User size={15} />}
                maxLength={USERNAME_MAX_LENGTH}
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                hint={`${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} chars: letters, numbers, _, -`}
              />
            </div>

            {profileError && (
              <div className="tcg-account-error" role="alert">
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div className="tcg-account-success" role="status">
                {profileSuccess}
              </div>
            )}

            <div className="tcg-account-form-actions">
              <Button
                type="submit"
                variant="primary"
                size="md"
                icon={<Check size={16} />}
                loading={isSavingProfile}
              >
                Save Username
              </Button>
            </div>
          </form>
        ) : (
          <form className="tcg-account-form" onSubmit={handleSavePassword}>
            <div className="tcg-account-field">
              <label
                htmlFor="tcg-account-current-password"
                className="tcg-account-label"
              >
                Current Password
              </label>
              <Input
                id="tcg-account-current-password"
                type="password"
                icon={<Lock size={15} />}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="tcg-account-field">
              <label
                htmlFor="tcg-account-new-password"
                className="tcg-account-label"
              >
                New Password
              </label>
              <Input
                id="tcg-account-new-password"
                type="password"
                icon={<Lock size={15} />}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
              />
            </div>

            <div className="tcg-account-field">
              <label
                htmlFor="tcg-account-confirm-password"
                className="tcg-account-label"
              >
                Confirm New Password
              </label>
              <Input
                id="tcg-account-confirm-password"
                type="password"
                icon={<Lock size={15} />}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {passwordError && (
              <div className="tcg-account-error" role="alert">
                {passwordError}
              </div>
            )}
            {passwordSuccess && (
              <div className="tcg-account-success" role="status">
                {passwordSuccess}
              </div>
            )}

            <div className="tcg-account-form-actions">
              <Button
                type="submit"
                variant="primary"
                size="md"
                icon={<KeyRound size={16} />}
                loading={isSavingPassword}
              >
                Update Password
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
