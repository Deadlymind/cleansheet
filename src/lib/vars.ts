import type { CSSProperties } from "react";

/** Values for a style sheet to work with: `style={vars({ "--row": 3 })}`. */
export const vars = (values: Record<`--${string}`, string | number | undefined>): CSSProperties => values as CSSProperties;
