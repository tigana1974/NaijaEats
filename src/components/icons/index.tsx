/**
 * NaijaEats icons: the Solar pack, shared with Spyda.
 *
 * Every screen imports from here. solar.generated.tsx is built by
 * scripts/build-solar-icons.mjs; add new icons to the table there.
 */
import { icon } from "./icon";

export type { IconProps } from "./icon";
export * from "./solar.generated";

/* Plain shapes that call sites fill through className (radio dots, stop button). */
export { Circle, Square } from "lucide-react";

/* Brand marks, and foods Solar has no drawing for. */
export { Facebook, Instagram, Twitter } from "lucide-react";
export {
  PiEggDuotone,
  PiFishDuotone,
  PiGrainsDuotone,
  PiPepperDuotone,
  PiWhatsappLogoDuotone,
} from "react-icons/pi";

/* Solar only has dollar, euro and ruble, so these follow its duotone recipe. */
const currency = (mark: string) =>
  `<circle cx="12" cy="12" r="10" fill="currentColor" opacity=".5"/><path stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="${mark}"/>`;

export const PiCurrencyNgnDuotone = /*#__PURE__*/ icon(
  "PiCurrencyNgnDuotone",
  currency("M9 16.5v-9l6 9v-9M7 10.75h10M7 13.25h10"),
);
export const PiCurrencyGbpDuotone = /*#__PURE__*/ icon(
  "PiCurrencyGbpDuotone",
  currency("M14.75 8.75A2.6 2.6 0 0 0 9.9 10v2.75c0 1.6-.5 2.9-1.4 3.75h6.75M8.25 12.5h4.5"),
);
