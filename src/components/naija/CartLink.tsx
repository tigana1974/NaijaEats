import type { ComponentProps, MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { isDesktopViewport, openCartDrawer } from "@/hooks/useCartDrawer";

/**
 * A link to the cart. Phones go to the cart page; desktop slides the cart in
 * over the current page. Ctrl/middle click still opens the page in a new tab.
 */
export function CartLink({ onClick, ...props }: Omit<ComponentProps<"a">, "href" | "ref">) {
  return (
    <Link
      {...props}
      to="/cart"
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!isDesktopViewport() || window.location.pathname === "/cart") return;
        event.preventDefault();
        openCartDrawer();
      }}
    />
  );
}
