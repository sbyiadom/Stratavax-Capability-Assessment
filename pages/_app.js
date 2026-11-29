// pages/_app.js
import { useEffect } from 'react';

export default function App({ Component, pageProps }) {
  
  // Register the Service Worker for PWA installation
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then(
        (registration) => {
          console.log("Service Worker registered successfully:", registration.scope);
        },
        (error) => {
          console.log("Service Worker registration failed:", error);
        }
      );
    }
  }, []);

  return <Component {...pageProps} />;
}
