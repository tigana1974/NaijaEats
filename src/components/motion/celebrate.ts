export type Celebration = { title: string; body?: string };

export const CELEBRATE_EVENT = "naijaeats:celebrate";

/** Show the full-screen "order paid" moment. The host lives in the root layout. */
export function celebrate(detail: Celebration) {
  window.dispatchEvent(new CustomEvent<Celebration>(CELEBRATE_EVENT, { detail }));
}
