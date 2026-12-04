import React from "react";
import { LogIn, UserPlus } from "lucide-react";
import { Button, EmptyState, type ModalService } from "@zephren/common/ui";
import { useOptionalTcgApp } from "../../context/TcgAppContext";
import { AuthModal } from "../AuthModal/AuthModal";
import "./AccountRequiredGate.css";

export interface AccountRequiredGateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  /** Optional ModalService override; defaults to `modalService` from `<TcgAppProvider>`. */
  modalService?: ModalService;
}

/**
 * Gate displayed on account-only views (Packs, Inventory, Decks) when browsing as a guest.
 */
export const AccountRequiredGate: React.FC<AccountRequiredGateProps> = ({
  title,
  description,
  icon,
  modalService: modalServiceProp,
}) => {
  const appCtx = useOptionalTcgApp();
  const modalService = modalServiceProp ?? appCtx?.modalService;

  const openAuthModal = (initialMode: "login" | "register") => {
    if (!modalService) {
      throw new Error(
        "AccountRequiredGate requires a `modalService` prop or an enclosing <TcgAppProvider> with `modalService` configured.",
      );
    }
    modalService.open(AuthModal, { initialMode });
  };

  return (
    <div className="tcg-account-gate">
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        className="tcg-account-gate-card"
        actions={
          <>
            <Button
              variant="primary"
              size="md"
              icon={<LogIn size={16} />}
              onClick={() => openAuthModal("login")}
            >
              Sign In
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<UserPlus size={16} />}
              onClick={() => openAuthModal("register")}
            >
              Create Account
            </Button>
          </>
        }
      />
    </div>
  );
};
