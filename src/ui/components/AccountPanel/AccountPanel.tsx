import React from "react";
import { LogIn, LogOut, User, UserPlus } from "lucide-react";
import { Badge, Button, type ModalService } from "@zephren/common/ui";
import { useAccount } from "../../context/AccountContext";
import { useOptionalTcgApp } from "../../context/TcgAppContext";
import { AccountModal } from "../AccountModal/AccountModal";
import { AuthModal } from "../AuthModal/AuthModal";
import "./AccountPanel.css";

export interface AccountPanelProps {
  collapsed?: boolean;
  /** Optional ModalService override; defaults to `modalService` from `<TcgAppProvider>`. */
  modalService?: ModalService;
}

/**
 * Compact grayscale account footer rendered at the bottom of the TCG sidebar.
 * Supports guest mode with quick Sign In / Sign Up actions, or opens AccountModal when signed in.
 */
export const AccountPanel: React.FC<AccountPanelProps> = ({
  collapsed = false,
  modalService: modalServiceProp,
}) => {
  const { account, isLoading, logout } = useAccount();
  const appCtx = useOptionalTcgApp();
  const modalService = modalServiceProp ?? appCtx?.modalService;

  const openAuthModal = (initialMode: "login" | "register") => {
    if (!modalService) {
      throw new Error(
        "AccountPanel requires a `modalService` prop or an enclosing <TcgAppProvider> with `modalService` configured.",
      );
    }
    modalService.open(AuthModal, { initialMode });
  };

  const openAccountModal = () => {
    if (!modalService) {
      throw new Error(
        "AccountPanel requires a `modalService` prop or an enclosing <TcgAppProvider> with `modalService` configured.",
      );
    }
    modalService.open(AccountModal, {});
  };

  if (isLoading) {
    if (collapsed) {
      return null;
    }
    return (
      <div className="tcg-account-panel">
        <span className="tcg-account-panel-status">Checking session...</span>
      </div>
    );
  }

  if (!account) {
    if (collapsed) {
      return (
        <div className="tcg-account-panel tcg-account-panel--collapsed">
          <Button
            variant="ghost"
            size="md"
            icon={<LogIn size={16} />}
            onClick={() => openAuthModal("login")}
            aria-label="Sign In"
            title="Sign In"
          />
          <Button
            variant="primary"
            size="md"
            icon={<UserPlus size={16} />}
            onClick={() => openAuthModal("register")}
            aria-label="Sign Up"
            title="Sign Up"
          />
        </div>
      );
    }

    return (
      <div className="tcg-account-panel">
        <div className="tcg-account-panel-guest-row">
          <span className="tcg-account-panel-guest-label">
            <User size={14} />
            <span>Playing as Guest</span>
          </span>
          <Badge size="sm">Optional</Badge>
        </div>

        <div className="tcg-account-panel-actions">
          <Button
            variant="secondary"
            size="md"
            icon={<LogIn size={15} />}
            className="tcg-account-panel-btn"
            onClick={() => openAuthModal("login")}
          >
            Sign In
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={<UserPlus size={15} />}
            className="tcg-account-panel-btn"
            onClick={() => openAuthModal("register")}
          >
            Sign Up
          </Button>
        </div>
      </div>
    );
  }

  if (collapsed) {
    return (
      <div className="tcg-account-panel tcg-account-panel--collapsed">
        <Button
          variant="ghost"
          size="md"
          icon={<User size={16} />}
          onClick={openAccountModal}
          aria-label={`Account settings (${account.username})`}
          title={account.username}
        />
        <Button
          variant="ghost"
          size="md"
          icon={<LogOut size={16} />}
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
        />
      </div>
    );
  }

  return (
    <div className="tcg-account-panel">
      <div className="tcg-account-panel-signed-in">
        <Button
          variant="ghost"
          size="md"
          icon={<User size={15} />}
          className="tcg-account-panel-user-btn"
          onClick={openAccountModal}
          title="Account settings"
        >
          <span className="tcg-account-panel-username">{account.username}</span>
        </Button>

        <Button
          variant="ghost"
          size="md"
          icon={<LogOut size={15} />}
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
        />
      </div>
    </div>
  );
};
