/** Color de cada club y el del texto que va encima (contraste AA comprobado en
 *  `scripts/lib.test.cjs`). Es el color de la camiseta o del escudo, oscurecido
 *  lo justo para que el blanco se lea. Un club sin color propio cae en el gris. */
export interface ClubColor {
  bg: string;
  ink: string;
}

const WHITE = "#ffffff";

export const CLUB_COLORS: Record<string, ClubColor> = {
  ASV: { bg: "#3a3f47", ink: WHITE },
  BAR: { bg: "#8f0f3d", ink: WHITE },
  BAS: { bg: "#7c1535", ink: WHITE },
  BES: { bg: "#3b3b40", ink: WHITE },
  DUB: { bg: "#7d5f34", ink: WHITE },
  HTA: { bg: "#c4141f", ink: WHITE },
  IST: { bg: "#0b408f", ink: WHITE },
  MAD: { bg: "#4b3f9e", ink: WHITE },
  MIL: { bg: "#bf1e2c", ink: WHITE },
  MUN: { bg: "#b80f2a", ink: WHITE },
  OLY: { bg: "#b5122c", ink: WHITE },
  PAM: { bg: "#c2410c", ink: WHITE },
  PAN: { bg: "#00613a", ink: WHITE },
  PAR: { bg: "#35353a", ink: WHITE },
  PRS: { bg: "#26357f", ink: WHITE },
  RED: { bg: "#ad0f27", ink: WHITE },
  TEL: { bg: "#f2c21a", ink: "#14130f" },
  ULK: { bg: "#1b3574", ink: WHITE },
  VIR: { bg: "#303036", ink: WHITE },
  ZAL: { bg: "#006637", ink: WHITE },
};

const FALLBACK: ClubColor = { bg: "#3a3d44", ink: WHITE };

export function clubColor(club: string | null | undefined): ClubColor {
  return CLUB_COLORS[club ?? ""] ?? FALLBACK;
}
