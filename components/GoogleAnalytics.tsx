"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getGoogleAnalyticsId, trackGAEvent } from "@/lib/analytics";

export default function GoogleAnalytics() {
  const pathname = usePathname();
  const measurementId = getGoogleAnalyticsId();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;
    trackGAEvent("page_view", {
      page_path: pathname,
      page_location: `${window.location.origin}${pathname}`,
      page_title: document.title
    });
  }, [pathname]);

  if (!measurementId) return null;

  const debugMode = process.env.NODE_ENV !== "production";
  const initialization = `
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
    window.gtag('js', new Date());
    window.gtag('config', ${JSON.stringify(measurementId)}, {
      send_page_view: false,
      debug_mode: ${debugMode}
    });
  `;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics-init" strategy="afterInteractive">
        {initialization}
      </Script>
    </>
  );
}
