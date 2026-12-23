import { useState } from "react";
import { createPortal } from "react-dom";
import { WalletPinDialog } from "@/components/naija/WalletPinDialog";

type PinRequest = { title?: string; amountLabel: string; onVerified: (pin: string) => void };

/**
 * Puts the wallet PIN in front of a payment. Call `askPin` where the charge
 * used to happen, charge inside `onVerified`, and render `pinDialog` anywhere.
 */
export function useWalletPin() {
  const [request, setRequest] = useState<PinRequest | null>(null);

  // In a portal so it sits above whichever sheet or shell started the payment.
  const pinDialog =
    request &&
    createPortal(
      <WalletPinDialog
        open
        title={request.title ?? "Authorise payment"}
        amountLabel={request.amountLabel}
        onClose={() => setRequest(null)}
        onVerified={(pin) => {
          // Close first: the caller's own button shows progress from here.
          setRequest(null);
          request.onVerified(pin);
        }}
      />,
      document.body,
    );

  return { askPin: setRequest, pinDialog };
}
