import { useState } from "react";
import {
  triggerHapticFeedback,
  triggerSuccessHaptic,
} from "@/utils/haptic-feedback";
import { useNavigate, useLocation, Link, Navigate } from "react-router-dom";
import { trackEvent } from "@/lib/analytics";
import { EmailNotVerifiedError } from "@/utils/auth-errors";
import { sanitizeRedirectPath } from "@/utils/safe-redirect";
import { useAuth } from "@/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardHeader,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import SEO from "@/components/SEO";
import AuthLayout from "@/components/auth/AuthLayout";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  // Set when the credentials were valid but the address is not verified yet.
  // Holding the address lets the user get a fresh link without re-typing it.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const { signIn, signInWithGoogle, resendVerificationEmail, user, loading } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Set by ProtectedRoute so a sign-in returns to the page that sent us here.
  // `sanitizeRedirectPath` resolves the value and rejects anything that does not
  // land back on this origin (`//evil.com`, `\evil.com`, control-character
  // tricks that WHATWG URL parsing would otherwise collapse into an off-site
  // host).
  const requested = (location.state as { from?: string } | null)?.from;
  const redirectTo = sanitizeRedirectPath(requested, window.location.origin);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHapticFeedback(20);
    setIsLoading(true);
    setUnverifiedEmail(null);
    try {
      await signIn(email, password);
      triggerSuccessHaptic();
      // The method is the useful signal; the address is PII and must not be
      // sent to Analytics (GA4 prohibits it in event parameters).
      await trackEvent({
        name: "user_login",
        params: {
          method: "email",
        },
      });
      navigate(redirectTo, { replace: true });
    } catch (error: unknown) {
      // Error toast is handled by AuthProvider. The unverified case gets an
      // inline recovery action instead, because the toast disappears.
      if (error instanceof EmailNotVerifiedError) {
        setUnverifiedEmail(error.email);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const target = unverifiedEmail ?? email;
    triggerHapticFeedback(20);
    setIsLoading(true);
    try {
      await resendVerificationEmail(target, password);
    } catch {
      // Toast is handled by AuthProvider.
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    triggerHapticFeedback(20);
    setIsLoading(true);
    try {
      const outcome = await signInWithGoogle();
      // "redirecting" means the popup was blocked and the browser is about to
      // be handed to Google; "cancelled" means a newer popup superseded this
      // one. Neither is a sign-in, so neither should toast or navigate.
      if (outcome !== "signed-in") return;

      await trackEvent({
        name: "user_login",
        params: {
          method: "google",
        },
      });
      navigate(redirectTo, { replace: true });
    } catch (error: unknown) {
      // Error toast is handled by AuthProvider
    } finally {
      setIsLoading(false);
    }
  };

  // Already signed in (or a sign-in landed us back here): do not show the form.
  if (!loading && user) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <AuthLayout>
      <SEO
        title="Sign In"
        description="Sign in to Let's Stream to access your watch history, watchlist, and personalized recommendations."
        noIndex={true}
      />
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <CardDescription>Sign in to your account to continue</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? "Signing in..." : "Sign in"}
            </Button>
            {unverifiedEmail && (
              <div
                className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100"
                role="alert"
              >
                <p>
                  <strong>{unverifiedEmail}</strong> still needs to be verified.
                </p>
                <p className="text-amber-100/80">
                  Check your inbox and spam folder, or send a new link. Your
                  password above is used to confirm it is your account.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleResendVerification}
                  disabled={isLoading || password.length === 0}
                >
                  Resend verification email
                </Button>
              </div>
            )}
            <div className="text-center text-sm">
              <Link
                to="/forgot-password"
                className="text-muted-foreground hover:text-white"
              >
                Forgot password?
              </Link>
            </div>
          </form>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <Separator />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">
                Or continue with
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            type="button"
            className="w-full"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
          >
            <svg
              className="mr-2 h-4 w-4"
              aria-hidden="true"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Continue with Google
          </Button>
        </CardContent>
        <CardFooter className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to="/signup" className="text-white hover:underline">
              Sign up
            </Link>
          </div>
        </CardFooter>
      </Card>
    </AuthLayout>
  );
}
