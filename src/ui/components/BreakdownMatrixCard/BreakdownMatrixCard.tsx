import React from "react";
import {
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@zephren/common/ui";
import {
  formatMetricNumber,
  type BreakdownMatrix,
} from "../../lib/cardStats";
import "./BreakdownMatrixCard.css";

export interface BreakdownMatrixCardProps {
  title: string;
  icon?: React.ReactNode;
  rowHeaderLabel: string;
  matrix: BreakdownMatrix;
  extraMetric?: "avgCost" | "uniqueCount";
  /** Label for the `avgCost` column header (defaults to "Avg Cost"). */
  avgCostHeaderLabel?: string;
}

/**
 * Displays a dynamic cross-tabulation matrix (such as Faction x Card Type or
 * Faction x Rarity) using the shared Table component.
 */
export const BreakdownMatrixCard: React.FC<BreakdownMatrixCardProps> = ({
  title,
  icon,
  rowHeaderLabel,
  matrix,
  extraMetric,
  avgCostHeaderLabel = "Avg Cost",
}) => {
  return (
    <Card className="breakdown-matrix-card">
      <CardHeader className="breakdown-matrix-header">
        <CardTitle icon={icon}>{title}</CardTitle>
        <Badge size="sm">{matrix.rows.length} groups</Badge>
      </CardHeader>

      <CardBody className="breakdown-matrix-body">
        {matrix.rows.length === 0 ? (
          <div className="breakdown-matrix-empty">No matching cards.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{rowHeaderLabel}</TableHead>
                {matrix.columns.map((column) => (
                  <TableHead key={column.key} className="breakdown-matrix-num">
                    {column.label}
                  </TableHead>
                ))}
                <TableHead className="breakdown-matrix-num">Total</TableHead>
                {extraMetric === "avgCost" && (
                  <TableHead className="breakdown-matrix-num">
                    {avgCostHeaderLabel}
                  </TableHead>
                )}
                {extraMetric === "uniqueCount" && (
                  <TableHead className="breakdown-matrix-num">Unique</TableHead>
                )}
              </TableRow>
            </TableHeader>

            <TableBody>
              {matrix.rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell className="breakdown-matrix-row-label">
                    {row.label}
                  </TableCell>
                  {matrix.columns.map((column) => {
                    const value = row.counts[column.key] ?? 0;
                    return (
                      <TableCell
                        key={column.key}
                        className={`breakdown-matrix-num ${
                          value === 0 ? "breakdown-matrix-zero" : ""
                        }`}
                      >
                        {value}
                      </TableCell>
                    );
                  })}
                  <TableCell className="breakdown-matrix-num breakdown-matrix-total">
                    {row.total}
                  </TableCell>
                  {extraMetric === "avgCost" && (
                    <TableCell className="breakdown-matrix-num">
                      {row.avgCost !== null
                        ? formatMetricNumber(row.avgCost)
                        : "-"}
                    </TableCell>
                  )}
                  {extraMetric === "uniqueCount" && (
                    <TableCell className="breakdown-matrix-num">
                      {row.uniqueCount}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardBody>
    </Card>
  );
};
