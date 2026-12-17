import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { reportError } from "../lib/report";
import { diagnosticError } from "../lib/diagnostics";
import { claimModuleReload, isModuleLoadError } from "../lib/module-recovery";
import { I18nProvider, resolveDeviceLang, translate } from "../lib/i18n";
import { getSettings } from "../lib/storage";
import { Toaster } from "../components/ui/sonner";
import { NativeHost } from "../components/NativeHost";
import { PlayJourney } from "../components/PlayJourney";
import { WebGate } from "../components/WebGate";

function useBoundaryLanguage() {
  const [lang, setLang] = useState("sv");
  useEffect(() => {
    const choice = getSettings().lang;
    setLang(choice === "auto" ? resolveDeviceLang(navigator.languages ?? [navigator.language]) : choice);
  }, []);
  return lang;
}

function NotFoundComponent() {
  const lang = useBoundaryLanguage();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{translate(lang, "notFoundTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{translate(lang, "notFoundText")}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {translate(lang, "goHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(diagnosticError(error));
  const router = useRouter();
  const lang = useBoundaryLanguage();
  useEffect(() => {
    try { reportLovableError(error, { boundary: "tanstack_root_error_component" }); } catch { /* the fallback must stay renderable */ }
    try { reportError("app_render_error", error); } catch { /* the error page must survive a logging failure */ }
  }, [error]);
  useEffect(() => {
    if (!isModuleLoadError(error)) return;
    try {
      if (claimModuleReload(window.location.href, window.sessionStorage)) window.location.reload();
    } catch { /* keep the recovery UI visible when storage or reload is unavailable */ }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{translate(lang, "loadErrorTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{translate(lang, "loadErrorText")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isModuleLoadError(error)) window.location.reload();
              else {
                router.invalidate();
                reset();
              }
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {translate(lang, "tryAgain")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {translate(lang, "goHome")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Mr B Chess" },
      { name: "description", content: "Schack på ett handgjort träbräde – spela mot datorn eller vänner." },
      { name: "author", content: "Mr B" },
      { property: "og:title", content: "Mr B Chess" },
      { property: "og:description", content: "Schack på ett handgjort träbräde – spela mot datorn eller vänner." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,600..900&family=Inter:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="sv">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <I18nProvider>
        <WebGate><Outlet /></WebGate>
        <NativeHost />
        <PlayJourney />
        <Toaster
          position="top-center"
          offset={{ top: "calc(16px + env(safe-area-inset-top))" }}
          mobileOffset={{ top: "calc(16px + env(safe-area-inset-top))" }}
        />
      </I18nProvider>
    </QueryClientProvider>
  );
}
