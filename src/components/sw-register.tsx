"use client";

import { useEffect } from "react";

/** Registra el service worker (necesario para instalar la app y mostrar la página sin conexión). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // En desarrollo los archivos compilados conservan el nombre aunque cambie su contenido,
    // y la caché del service worker serviría código viejo: se desactiva y se limpia.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .then(() => ("caches" in window ? caches.keys() : []))
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
      return;
    }

    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sin service worker la app sigue funcionando como web; solo no se podrá instalar.
    });
  }, []);

  return null;
}
