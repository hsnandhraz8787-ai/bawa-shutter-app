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
  void navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => undefined);
}

export default function PwaRegistration() {
  useEffect(() => {
    registerAppWorker();
  }, []);
  return null;
}