import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Storefront from "./pages/Storefront";

const AppShell = lazy(() => import("./components/app/AppShell"));
const Overview = lazy(() => import("./pages/app/Overview"));
const Setup = lazy(() => import("./pages/app/Setup"));
const Studio = lazy(() => import("./pages/app/Studio"));
const PromoStudio = lazy(() => import("./pages/app/PromoStudio"));
const Leads = lazy(() => import("./pages/app/Leads"));
const Automations = lazy(() => import("./pages/app/Automations"));
const WorkflowDetail = lazy(() => import("./pages/app/WorkflowDetail"));
const Guide = lazy(() => import("./pages/app/Guide"));
const Admin = lazy(() => import("./pages/app/Admin"));

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-clay" />
    </div>
  );
}

function AppRoutes() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      <Route path="/s/:slug" component={Storefront} />
      <Route path="/404" component={NotFound} />
      <Route path="/app">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Overview />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/setup">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Setup />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/storefront">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Studio />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/promo">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <PromoStudio />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/leads">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Leads />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/automations">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Automations />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/automations/:id">
        {params => (
          <AppShell>
            <Suspense fallback={<PageFallback />}>
              <WorkflowDetail id={Number(params.id)} />
            </Suspense>
          </AppShell>
        )}
      </Route>
      <Route path="/app/admin">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Admin />
          </Suspense>
        </AppShell>
      </Route>
      <Route path="/app/guide">
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Guide />
          </Suspense>
        </AppShell>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="top-center" />
          <AppRoutes />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
