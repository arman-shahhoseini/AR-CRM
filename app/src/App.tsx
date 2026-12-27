import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router";
import { getSolutionPage } from "@contracts/templates";
import { RequireAuth, RequireSuperAdmin, RedirectPreserveSearch, RouteLoading } from "@/components/RouteGuards";

// Layouts
const MarketingLayout = lazy(() => import("@/components/marketing/MarketingLayout"));

// Public marketing & content pages
const PublicHome = lazy(() => import("@/pages/public/Home"));
const FeaturesPage = lazy(() => import("@/pages/public/Features"));
const SolutionsPage = lazy(() => import("@/pages/public/Solutions"));
const SolutionDetailPage = lazy(() => import("@/pages/public/SolutionDetail"));
const IndustriesPage = lazy(() => import("@/pages/public/Industries"));
const PricingPage = lazy(() => import("@/pages/public/Pricing"));
const AboutPage = lazy(() => import("@/pages/public/About"));
const ContactPage = lazy(() => import("@/pages/public/Contact"));
const FaqPage = lazy(() => import("@/pages/public/Faq"));
const BlogPage = lazy(() => import("@/pages/public/Blog"));
const BlogPostPage = lazy(() => import("@/pages/public/BlogPost"));
const HelpPage = lazy(() => import("@/pages/public/Help"));
const PrivacyPage = lazy(() => import("@/pages/public/Privacy"));
const TermsPage = lazy(() => import("@/pages/public/Terms"));

// Auth pages
const LoginPage = lazy(() => import("@/pages/Login"));
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/ResetPasswordPage"));
const VerifyEmailPage = lazy(() => import("@/pages/auth/VerifyEmailPage"));
const InvitePage = lazy(() => import("@/pages/auth/InvitePage"));
const OnboardingPage = lazy(() => import("@/pages/auth/OnboardingPage"));

// Demo & workspace slug resolution
const DemoHubPage = lazy(() => import("@/pages/demo/DemoHubPage"));
const DemoEnterPage = lazy(() => import("@/pages/demo/DemoEnterPage"));
const SlugResolverPage = lazy(() => import("@/pages/demo/SlugResolverPage"));

// Billing gateway callback & sandbox bank screens
const BillingCallbackPage = lazy(() => import("@/pages/billing/BillingCallbackPage"));
const SandboxBankPage = lazy(() => import("@/pages/billing/SandboxBankPage"));

// Workspace & super-admin
const WorkspacePage = lazy(() => import("@/pages/workspace/WorkspacePage"));
const AdminConsolePage = lazy(() => import("@/pages/admin/AdminConsolePage"));
const NotFound = lazy(() => import("@/pages/NotFound"));

/**
 * Scroll to top on route-path changes (preserving scroll on query-only changes such as
 * filtering or pagination) and handle in-page hash anchors cleanly.
 */
function RouteEffects() {
  const location = useLocation();

  useEffect(() => {
    document.documentElement.lang = "fa";
    document.documentElement.dir = "rtl";
  }, []);

  useEffect(() => {
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname, location.hash]);

  return null;
}

/**
 * Server SEO middleware serves canonical metadata for root-level industry slugs
 * (e.g. /cafe, /real-estate). Redirect them to their canonical /solutions/:slug URL
 * and render a real 404 for unknown single-segment paths.
 */
function RootSlugRoute() {
  const { slug = "" } = useParams<{ slug: string }>();
  const location = useLocation();
  const decoded = decodeURIComponent(slug);
  if (decoded && getSolutionPage(decoded)) {
    return <Navigate to={{ pathname: `/solutions/${encodeURIComponent(decoded)}`, search: location.search }} replace />;
  }
  return <NotFound />;
}

function S({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteLoading />}>{children}</Suspense>;
}

export default function App() {
  return (
    <>
      <RouteEffects />
      <S>
        <Routes>
          {/* Public marketing, content, and container-style auth pages (with site header/footer) */}
          <Route element={<MarketingLayout />}>
            <Route path="/" element={<PublicHome />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/solutions" element={<SolutionsPage />} />
            <Route path="/solutions/:slug" element={<SolutionDetailPage />} />
            <Route path="/industries" element={<IndustriesPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/blog/:slug" element={<BlogPostPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify" element={<VerifyEmailPage />} />
            <Route path="/invite/:token" element={<InvitePage />} />

            {/* Root-level industry short slugs (/cafe, /real-estate, ...) or 404 */}
            <Route path="/:slug" element={<RootSlugRoute />} />

            {/* Catch-all public 404 inside site chrome */}
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Authenticated onboarding wizard (own full-screen layout) */}
          <Route
            path="/onboarding"
            element={
              <RequireAuth>
                <OnboardingPage />
              </RequireAuth>
            }
          />

          {/* Public demo hub & direct demo entry screens */}
          <Route path="/demo" element={<DemoHubPage />} />
          <Route path="/demo/:slug" element={<DemoEnterPage />} />
          <Route path="/w/:slug" element={<SlugResolverPage />} />

          {/* Payment gateway callback, subscription shortcut, and sandbox bank */}
          <Route path="/billing/callback" element={<BillingCallbackPage />} />
          <Route path="/billing" element={<RedirectPreserveSearch to="/app/billing" />} />
          <Route path="/pay/sandbox/:authority" element={<SandboxBankPage />} />

          {/* Super-admin console: client guard + backend adminQuery verification */}
          <Route
            path="/admin"
            element={
              <RequireSuperAdmin>
                <AdminConsolePage />
              </RequireSuperAdmin>
            }
          />

          {/*
            Workspace: supports both authenticated members' private orgs AND anonymous public demo.
            Private tenant access is enforced server-side by resolveTenant (org membership required).
            Module-level permission guards are enforced via visibleModules, findModuleForPath, and requirePerm.
          */}
          <Route path="/app" element={<WorkspacePage />} />
          <Route path="/app/*" element={<WorkspacePage />} />

          {/* Legacy auth aliases */}
          <Route path="/auth" element={<RedirectPreserveSearch to="/login" />} />
          <Route path="/auth/login" element={<RedirectPreserveSearch to="/login" />} />
          <Route path="/auth/register" element={<RedirectPreserveSearch to="/register" />} />
        </Routes>
      </S>
    </>
  );
}
