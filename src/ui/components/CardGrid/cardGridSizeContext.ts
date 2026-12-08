import { createContext, useContext } from "react";
import {
  DEFAULT_CARD_GRID_SIZE,
  type CardGridSize,
} from "../../lib/useCardGridSize";

/**
 * Shares the active <CardGrid /> cardSize preset with descendant <CardGridTile />
 * items so custom child tiles automatically resize without repeating the prop.
 */
export const CardGridSizeContext = createContext<CardGridSize>(
  DEFAULT_CARD_GRID_SIZE,
);

export function useCardGridSizeContext(): CardGridSize {
  return useContext(CardGridSizeContext);
}
