import React, { useEffect, useState, useRef } from "react";
import { LazyMotion, domAnimation } from "motion/react";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import RouteLoading from "@/components/ui/route-loading";
import { ThemeProvider } from "./contexts/theme";
import { UserPreferencesProvider } from "./contexts/user-preferences";
import { WatchHistoryProvider } from "./contexts/watch-history-context";
import { FavoritesProvider } from "./contexts/favorites-context";
import { WatchlistProvider } from "./contexts/watchlist-context";
import { UserProfileProvider } from "./contexts/user-profile-context";
import { NotificationProvider } from "./contexts/notification-context";
import { ServiceWorkerErrorBoundary } from "./components/ServiceWorkerErrorBoundary";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ServiceWorkerDebugPanel } from "./components/ServiceWorkerDebugPanel";
import { AuthProvider } from "./hooks/auth-context";
import SEO from "./components/SEO";
import SkipToContent from "./components/SkipToContent";
import AppRoutes from "./routes.tsx";
import { useToast } from "./components/ui/use-toast";
import { Toaster } from "./components/ui/toaster";
import "./styles/notifications.css";

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 15,
        gcTime: 1000 * 60 * 60 * 24,
        retry: 2,
        refetchOnWindowFocus: false,
        refetchOnReconnect: "always",
      },
      mutations: {
        retry: 1,
      },
    },
  });

function QueryClientProviderWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient, setQueryClient] = useState<QueryClient | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const client = createQueryClient();
    setQueryClient(client);
  }, []);

  if (!queryClient) {
    return <RouteLoading label="Starting up" />;
  }

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function App() {
  const isDevelopment = import.meta.env.DEV;
  // The service-worker panel is a fixed bottom-right overlay and covered the
  // player on phones, so dev did not look like the product being designed.
  // Opt in with VITE_DEBUG_OVERLAYS=true when working on the service worker.
  const showDevOverlays =
    isDevelopment && import.meta.env.VITE_DEBUG_OVERLAYS === "true";
  const { toast } = useToast();

  // `scripts/inject-seo.cjs` prerenders per-route SEO tags so crawlers that do
  // not run JS see the right title/description/canonical. React Helmet then
  // renders its own copy of those tags, which left every page with two
  // canonicals, two descriptions and two titles. Worse, the prerendered tags
  // were never updated on client-side navigation, so the first canonical kept
  // pointing at the previous route. Hand the head over to Helmet and drop the
  // prerendered copies once it has them.
  useEffect(() => {
    document.head
      .querySelectorAll("[data-static-seo]")
      .forEach(element => element.remove());
  }, []);

  useEffect(() => {
    const handleError = (event: CustomEvent) => {
      const { title, description, variant } = event.detail;
      toast({ title, description, variant });
    };

    window.addEventListener("app-error", handleError as EventListener);
    return () =>
      window.removeEventListener("app-error", handleError as EventListener);
  }, [toast]);

  return (
    <HelmetProvider>
      <SkipToContent />
      <SEO themeColor="#09090b" />
      <QueryClientProviderWrapper>
        <BrowserRouter>
          <LazyMotion features={domAnimation}>
            <ServiceWorkerErrorBoundary>
              <ErrorBoundary>
                <ThemeProvider>
                  <NotificationProvider>
                    <AuthProvider>
                      <UserPreferencesProvider>
                        <WatchHistoryProvider>
                          <FavoritesProvider>
                            <WatchlistProvider>
                              <UserProfileProvider>
                                {showDevOverlays && <ServiceWorkerDebugPanel />}
                                <AppRoutes />
                                <Toaster />
                              </UserProfileProvider>
                            </WatchlistProvider>
                          </FavoritesProvider>
                        </WatchHistoryProvider>
                      </UserPreferencesProvider>
                    </AuthProvider>
                  </NotificationProvider>
                </ThemeProvider>
              </ErrorBoundary>
            </ServiceWorkerErrorBoundary>
          </LazyMotion>
        </BrowserRouter>
      </QueryClientProviderWrapper>
    </HelmetProvider>
  );
}

export default App;
