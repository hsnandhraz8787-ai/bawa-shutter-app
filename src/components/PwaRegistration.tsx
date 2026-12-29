import { useEffect } from "react";

export function canRegisterAppWorker(
  _hostname: string,
  production: boolean,
  isEmbedded: boolean,
  disabled: boolean,
): boolean {
  return production && !isEmbedded && !disabled;
}

function registerAppWorker() {
  if (!("serviceWorker" in navigator)) return;
  const isEmbedded = window.self !== window.top;
  const disabled = new URLSearchParams(window.location.search).get("sw") === "off";
  if (!canRegisterAppWorker(window.location.hostname, import.meta.env.PROD, isEmbedded, disabled)) {
    return;
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;

  const reloadOnce = () => {
    if (hadController && !reloaded) {
      reloaded = true;
      window.location.reload();
    }
  };

  navigator.serviceWorker.addEventListener("controllerchange", reloadOnce);

  void navigator.serviceWorker
    .register("./sw.js", { scope: "./", updateViaCache: "none" })
    .then((reg) => {
      if (reg.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            installing.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
      void reg.update().catch(() => undefined);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          void reg.update().catch(() => undefined);
        }
      });
    })
    .catch(() => undefined);
}

export default function PwaRegistration() {
  useEffect(() => {
    registerAppWorker();
  }, []);
  return null;
}