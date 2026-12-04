import React, { useState } from "react";
import { Layers, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button, ThemeToggle } from "@zephren/common/ui";
import "./NavSidebar.css";

export interface NavSidebarItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface NavSidebarProps {
  title: string;
  brandIcon?: React.ReactNode;
  items: NavSidebarItem[];
  activeItemId: string;
  onSelectItem: (itemId: string) => void;
  navAriaLabel?: string;
  defaultCollapsed?: boolean;
  footer?: React.ReactNode | ((collapsed: boolean) => React.ReactNode);
}

/**
 * Shared slim grayscale navigation sidebar with brand header, theme toggle,
 * collapse toggle, primary vertical navigation items, and an optional footer slot.
 */
export const NavSidebar: React.FC<NavSidebarProps> = ({
  title,
  brandIcon = <Layers size={18} />,
  items,
  activeItemId,
  onSelectItem,
  navAriaLabel = "Primary navigation",
  defaultCollapsed = false,
  footer,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(defaultCollapsed);

  const renderedFooter =
    typeof footer === "function" ? footer(isCollapsed) : footer;

  return (
    <aside
      className={`tcg-nav-sidebar ${isCollapsed ? "tcg-nav-sidebar--collapsed" : ""}`}
    >
      <header className="tcg-nav-sidebar-header">
        {!isCollapsed && (
          <div className="tcg-nav-sidebar-brand">
            {brandIcon}
            <span className="tcg-nav-sidebar-title">{title}</span>
          </div>
        )}

        <div className="tcg-nav-sidebar-header-actions">
          {!isCollapsed && <ThemeToggle size="md" />}
          <Button
            variant="ghost"
            size="md"
            icon={
              isCollapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <PanelLeftClose size={16} />
              )
            }
            onClick={() => setIsCollapsed((prev) => !prev)}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          />
          {isCollapsed && <ThemeToggle size="md" />}
        </div>
      </header>

      <nav className="tcg-nav-sidebar-nav" aria-label={navAriaLabel}>
        {items.map((item) => {
          const isActive = item.id === activeItemId;
          return (
            <Button
              key={item.id}
              variant={isActive ? "primary" : "ghost"}
              size="md"
              icon={item.icon}
              className={`tcg-nav-sidebar-btn ${isActive ? "tcg-nav-sidebar-btn--active" : ""}`}
              onClick={() => onSelectItem(item.id)}
              aria-label={item.label}
              title={isCollapsed ? item.label : undefined}
            >
              {!isCollapsed && item.label}
            </Button>
          );
        })}
      </nav>

      {renderedFooter && (
        <>
          <div className="tcg-nav-sidebar-spacer" />
          {renderedFooter}
        </>
      )}
    </aside>
  );
};
