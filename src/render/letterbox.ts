/**
 * The cut-scenes' wide frame: 2.39:1, the shape of a cinema picture. The bars are worked out from the window, so the
 * picture is that shape on a 16:9 screen (12.8 % each) and on a Steam Deck (16.5 %); on an ultrawide the picture already
 * is, and a thin bar stays for looks; a phone held upright would be left with a strip, so there they stop at 16.5 %.
 */
export const FRAME = 2.39;
export const BAR_MIN = 0.045, BAR_MAX = 0.165;
/** each bar's height, as a part of the window's */
export const barFor = (w: number, h: number) => Math.min(BAR_MAX, Math.max(BAR_MIN, (1 - w / Math.max(1, h) / FRAME) / 2));
