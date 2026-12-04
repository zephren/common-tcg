import React from "react";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
} from "@zephren/common/ui";
import {
  formatMetricNumber,
  type DistributionBucket,
  type NumericSummary,
} from "../../lib/cardStats";
import "./DistributionCard.css";

export interface DistributionCardProps {
  title: string;
  icon?: React.ReactNode;
  badgeText?: string;
  buckets: DistributionBucket[];
  summary?: NumericSummary | null;
  footerNote?: string;
  emptyText?: string;
}

/**
 * Reusable grayscale card that renders a dynamic horizontal bar distribution
 * along with optional numeric summary metrics (Min, Avg, Median, Max).
 * Bar widths are rendered via SVG geometry to avoid inline CSS styles.
 */
export const DistributionCard: React.FC<DistributionCardProps> = ({
  title,
  icon,
  badgeText,
  buckets,
  summary,
  footerNote,
  emptyText = "No matching cards.",
}) => {
  const maxCount = buckets.reduce(
    (max, bucket) => Math.max(max, bucket.count),
    0,
  );

  // Render numeric summary stats from a config array
  const summaryItems = summary
    ? [
        { label: "Min", value: formatMetricNumber(summary.min) },
        { label: "Avg", value: formatMetricNumber(summary.mean) },
        { label: "Med", value: formatMetricNumber(summary.median) },
        { label: "Max", value: formatMetricNumber(summary.max) },
      ]
    : [];

  return (
    <Card className="distribution-card">
      <CardHeader className="distribution-card-header">
        <CardTitle icon={icon}>{title}</CardTitle>
        {badgeText && <Badge size="sm">{badgeText}</Badge>}
      </CardHeader>

      <CardBody className="distribution-card-body">
        {summaryItems.length > 0 && (
          <div className="distribution-summary-strip">
            {summaryItems.map((item) => (
              <div key={item.label} className="distribution-summary-item">
                <span className="distribution-summary-label">{item.label}</span>
                <span className="distribution-summary-value">{item.value}</span>
              </div>
            ))}
          </div>
        )}

        {buckets.length === 0 ? (
          <div className="distribution-empty">{emptyText}</div>
        ) : (
          <div className="distribution-list">
            {buckets.map((bucket) => {
              const barWidth =
                maxCount > 0 ? (bucket.count / maxCount) * 100 : 0;

              return (
                <div key={bucket.key} className="distribution-row">
                  <div className="distribution-row-label" title={bucket.label}>
                    {bucket.label}
                  </div>
                  <div
                    className="distribution-bar-track"
                    aria-hidden="true"
                  >
                    <svg
                      className="distribution-bar-svg"
                      viewBox="0 0 100 8"
                      preserveAspectRatio="none"
                    >
                      <rect
                        className="distribution-bar-bg"
                        x="0"
                        y="0"
                        width="100"
                        height="8"
                        rx="2"
                      />
                      {barWidth > 0 && (
                        <rect
                          className="distribution-bar-fill"
                          x="0"
                          y="0"
                          width={barWidth}
                          height="8"
                          rx="2"
                        />
                      )}
                    </svg>
                  </div>
                  <div className="distribution-row-value">
                    <span className="distribution-row-count">
                      {bucket.count}
                    </span>
                    <span className="distribution-row-pct">
                      {Math.round(bucket.percentage)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {footerNote && (
          <div className="distribution-footer-note">{footerNote}</div>
        )}
      </CardBody>
    </Card>
  );
};
