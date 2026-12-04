import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Clock, PackageOpen } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  LoadingOverlay,
  PageHeader,
} from "@zephren/common/ui";
import type {
  BoosterPackConfig,
  DailyPackStatus,
  PulledPackCard,
} from "../../../types/pack";
import { useAccount } from "../../context/AccountContext";
import { useTcgApp } from "../../context/TcgAppContext";
import {
  formatUtcCountdown,
  getPackSummaryTags,
} from "../../lib/collectionHelpers";
import { AccountRequiredGate } from "../../components/AccountRequiredGate/AccountRequiredGate";
import { PackRevealStage } from "../../components/PackRevealStage/PackRevealStage";
import "./BoosterPacksView.css";

interface ActivePackReveal {
  pack: BoosterPackConfig;
  /** Null while inspecting the sealed 3D pack before tearing it open. */
  cards: PulledPackCard[] | null;
  initialRevealedAll: boolean;
}

/**
 * Daily Booster Pack selection and opening view for signed-in players.
 */
export const BoosterPacksView: React.FC = () => {
  const navigate = useNavigate();
  const { account, isLoading: isAccountLoading } = useAccount();
  const {
    apiClient,
    cards,
    factions,
    rarities,
    routes,
    packCategorySections,
    renderPackIcon,
  } = useTcgApp();

  const [packs, setPacks] = useState<BoosterPackConfig[]>([]);
  const [dailyStatus, setDailyStatus] = useState<DailyPackStatus | null>(null);
  const [isLoadingPacks, setIsLoadingPacks] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [activeReveal, setActiveReveal] = useState<ActivePackReveal | null>(
    null,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadPacks = useCallback(async () => {
    if (!apiClient) {
      setErrorMessage("TCG API client is not configured.");
      setIsLoadingPacks(false);
      return;
    }
    setIsLoadingPacks(true);
    setErrorMessage("");
    try {
      const response = await apiClient.getBoosterPacks();
      setPacks(response.packs);
      setDailyStatus(response.dailyStatus);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load booster packs.",
      );
    } finally {
      setIsLoadingPacks(false);
    }
  }, [apiClient]);

  useEffect(() => {
    setActiveReveal(null);
    if (!isAccountLoading) {
      void loadPacks();
    }
  }, [account?.id, isAccountLoading, loadPacks]);

  // Tick UTC reset countdown once per second while waiting for the next daily pack
  useEffect(() => {
    if (!dailyStatus || dailyStatus.canOpenToday) {
      return;
    }

    const resetMs = new Date(dailyStatus.nextResetAt).getTime();
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= resetMs) {
        void loadPacks();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [dailyStatus, loadPacks]);

  const packsById = useMemo(
    () => new Map(packs.map((pack) => [pack.id, pack])),
    [packs],
  );

  // Build effective sections from TcgAppConfig or fall back to a single catch-all section
  const resolvedSections = useMemo(() => {
    if (packCategorySections && packCategorySections.length > 0) {
      return packCategorySections.map((section) => ({
        id: section.id ?? section.category,
        title: section.title,
        description: section.description ?? section.subtitle ?? "",
        packs: packs.filter((pack) => pack.category === section.category),
      }));
    }
    return [
      {
        id: "all",
        title: "Available Packs",
        description: "Choose a booster pack to open.",
        packs,
      },
    ];
  }, [packCategorySections, packs]);

  // Enter the 3D sealed-pack stage without claiming yet so the player can inspect or go back
  const handleSelectPack = (pack: BoosterPackConfig) => {
    if (!dailyStatus?.canOpenToday) return;
    setErrorMessage("");
    setActiveReveal({
      pack,
      cards: null,
      initialRevealedAll: false,
    });
  };

  // Called when the player completes tearing open the sealed 3D booster pack
  const handleClaimActivePack = useCallback(async (): Promise<
    PulledPackCard[]
  > => {
    if (!apiClient) {
      throw new Error("TCG API client is not configured.");
    }
    if (!activeReveal) {
      throw new Error("No booster pack selected.");
    }
    const packId = activeReveal.pack.id;
    try {
      const response = await apiClient.openDailyBoosterPack({ packId });
      setDailyStatus(response.dailyStatus);
      setActiveReveal((prev) =>
        prev && prev.pack.id === packId
          ? { ...prev, cards: response.cards }
          : prev,
      );
      return response.cards;
    } catch (err) {
      // Refresh daily status in case the pack was claimed in another tab/session
      void loadPacks();
      throw err;
    }
  }, [apiClient, activeReveal, loadPacks]);

  const handleReviewToday = () => {
    const last = dailyStatus?.lastOpenedToday;
    if (!last) return;
    const pack = packsById.get(last.packId);
    if (!pack) return;
    setActiveReveal({
      pack,
      cards: last.cards,
      initialRevealedAll: true,
    });
  };

  const countdownLabel = dailyStatus
    ? formatUtcCountdown(dailyStatus.nextResetAt, nowMs)
    : "";

  const inventoryRoute = routes?.inventory ?? "/inventory";

  const headerStatusBadge = !account ? (
    <Badge size="sm">Account Required</Badge>
  ) : dailyStatus?.canOpenToday ? (
    <Badge size="sm" variant="primary">
      Daily Pack Available
    </Badge>
  ) : dailyStatus ? (
    <Badge size="sm" icon={<Clock size={12} />}>
      Next Pack in {countdownLabel}
    </Badge>
  ) : null;

  return (
    <div className="tcg-packs-view">
      <PageHeader
        className="tcg-view-header"
        icon={<PackageOpen size={20} />}
        title="Booster Packs"
        description="Open one daily booster pack per UTC day to expand your card collection and hunt holo finishes."
        actions={headerStatusBadge}
      />

      {isAccountLoading || (account && isLoadingPacks) ? (
        <div className="tcg-packs-loading">
          <LoadingOverlay
            fullScreen={false}
            title="Loading booster packs..."
            subtitle="Checking your daily pack status."
          />
        </div>
      ) : !account ? (
        <AccountRequiredGate
          icon={<PackageOpen size={40} />}
          title="Sign in to open daily booster packs"
          description="Booster packs and player inventories are tied to your account. Sign in or create a free account to claim your daily pack."
        />
      ) : activeReveal ? (
        <div className="tcg-packs-content">
          <PackRevealStage
            pack={activeReveal.pack}
            cards={activeReveal.cards}
            initialRevealedAll={activeReveal.initialRevealedAll}
            onClaimPack={
              activeReveal.cards === null ? handleClaimActivePack : undefined
            }
            onBackToPacks={() => setActiveReveal(null)}
            onGoToInventory={() => navigate(inventoryRoute)}
          />
        </div>
      ) : (
        <div className="tcg-packs-content">
          {errorMessage && (
            <div className="tcg-packs-error">{errorMessage}</div>
          )}

          {dailyStatus && !dailyStatus.canOpenToday && (
            <Card size="md" className="tcg-packs-cooldown-banner">
              <div className="tcg-packs-cooldown-info">
                <div className="tcg-packs-cooldown-title-row">
                  <Clock size={16} />
                  <h2 className="tcg-packs-cooldown-title">
                    Daily Pack Already Claimed Today ({dailyStatus.utcDay})
                  </h2>
                </div>
                <p className="tcg-packs-cooldown-desc">
                  {dailyStatus.lastOpenedToday
                    ? `You opened ${packsById.get(dailyStatus.lastOpenedToday.packId)?.name ?? dailyStatus.lastOpenedToday.packId}. `
                    : ""}
                  Your next daily booster pack unlocks at 00:00 UTC (
                  {countdownLabel} remaining).
                </p>
              </div>
              {dailyStatus.lastOpenedToday && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleReviewToday}
                >
                  Review Today&apos;s Pulls
                </Button>
              )}
            </Card>
          )}

          {resolvedSections.map((section) => {
            if (section.packs.length === 0) return null;

            return (
              <section key={section.id} className="tcg-packs-section">
                <div className="tcg-packs-section-header">
                  <h2 className="tcg-packs-section-title">{section.title}</h2>
                  {section.description && (
                    <p className="tcg-packs-section-desc">
                      {section.description}
                    </p>
                  )}
                </div>

                <div className="tcg-packs-grid">
                  {section.packs.map((pack) => {
                    const summaryTags = getPackSummaryTags(pack, {
                      totalCardCount: cards.length,
                      factions,
                      rarities,
                    });
                    const isDisabled = !dailyStatus?.canOpenToday;

                    return (
                      <Card key={pack.id} size="md" className="tcg-pack-card">
                        <div className="tcg-pack-card-top">
                          <div className="tcg-pack-card-emblem">
                            {renderPackIcon ? (
                              renderPackIcon(pack)
                            ) : (
                              <PackageOpen size={20} />
                            )}
                          </div>
                          <div className="tcg-pack-card-heading">
                            <h3 className="tcg-pack-card-name">{pack.name}</h3>
                            <span className="tcg-pack-card-subtitle">
                              {pack.subtitle}
                            </span>
                          </div>
                        </div>

                        <p className="tcg-pack-card-desc">
                          {pack.description}
                        </p>

                        <div className="tcg-pack-card-tags">
                          {summaryTags.map((tag) => (
                            <Badge key={`${pack.id}-${tag}`} size="sm">
                              {tag}
                            </Badge>
                          ))}
                        </div>

                        <div className="tcg-pack-card-actions">
                          <Button
                            variant="primary"
                            size="md"
                            icon={<PackageOpen size={16} />}
                            disabled={isDisabled}
                            onClick={() => handleSelectPack(pack)}
                          >
                            Open Daily Pack
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
