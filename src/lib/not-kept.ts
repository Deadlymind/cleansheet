import { useEffect } from "react";

/**
 * Work that this browser does not keep would be gone with the page. As long as there is some, closing the page asks
 * first, and the button to the other design opens a tab of its own (src/design/DesignSwitch.tsx).
 */
export function useNotKept(there: boolean): void {
  useEffect(() => {
    window.loadoutOpenWork = there;
    if (!there) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => {
      window.loadoutOpenWork = false;
      window.removeEventListener("beforeunload", ask);
    };
  }, [there]);
}
