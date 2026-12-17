// src/utils/auth-errors.ts
// Comprehensive mapping of Firebase Auth error codes to user-friendly messages with recovery suggestions

interface AuthErrorConfig {
  title: string;
  description: string;
  suggestion?: string;
  isNetworkError?: boolean;
}

/**
 * Base class for errors this app raises itself, after it has already shown the
 * user a specific toast. Callers re-throw these untouched so the generic
 * "unexpected error" handler cannot add a second, contradictory toast
 * (`signIn` used to say "Email Not Verified" and then "Login Failed").
 */
export class AuthFlowError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AuthFlowError";
    this.code = code;
  }
}

/**
 * Carries the normalised email so the login page can offer "resend verification"
 * without making the user re-type it.
 */
export class EmailNotVerifiedError extends AuthFlowError {
  readonly email: string;
  constructor(email: string) {
    super(
      "app/email-not-verified",
      "Please verify your email before signing in."
    );
    this.name = "EmailNotVerifiedError";
    this.email = email;
  }
}

/** Thrown when the account exists but the verification mail could not be sent. */
export class VerificationEmailFailedError extends AuthFlowError {
  constructor() {
    super(
      "app/verification-email-failed",
      "The account was created but the verification email could not be sent."
    );
    this.name = "VerificationEmailFailedError";
  }
}

// Map of Firebase Auth error codes to user-friendly messages
const AUTH_ERROR_MESSAGES: Record<string, AuthErrorConfig> = {
  // Email/password errors
  "auth/invalid-email": {
    title: "Invalid Email",
    description: "The email address format is not correct.",
    suggestion: "Please enter a valid email like example@domain.com",
  },
  "auth/user-disabled": {
    title: "Account Disabled",
    description: "Your account has been disabled.",
    suggestion: "Please contact support for assistance.",
  },
  "auth/user-not-found": {
    title: "Could Not Sign In",
    description: "We couldn't sign you in with those details.",
    suggestion:
      "Check the email address, or reset your password if you've forgotten it.",
  },
  "auth/wrong-password": {
    title: "Could Not Sign In",
    description: "We couldn't sign you in with those details.",
    suggestion:
      "Check the password, or reset it if you've forgotten it. Signing in with Google also works if you used it before.",
  },
  "auth/invalid-credential": {
    title: "Invalid Credentials",
    description: "The email or password you entered is incorrect.",
    suggestion: "Please double-check your credentials and try again.",
  },
  "auth/too-many-requests": {
    title: "Too Many Attempts",
    description: "We've noticed multiple failed login attempts.",
    suggestion: "Please wait a few minutes before trying again.",
  },

  // Sign up specific errors
  "auth/email-already-in-use": {
    title: "Account Issue",
    description:
      "We couldn't create an account with this email. If you already have one, sign in or reset your password.",
    suggestion:
      "If you signed up before, check your inbox for the verification link.",
  },
  "auth/weak-password": {
    title: "Weak Password",
    description: "Your password does not meet the requirements.",
    suggestion:
      "Use at least 8 characters with upper and lower case letters, a number and a symbol.",
  },
  // Raised when the project's server-side password policy rejects the value.
  // The client validator (utils/password-validation.ts) mirrors this policy.
  "auth/password-does-not-meet-requirements": {
    title: "Password Not Accepted",
    description: "Your password does not meet the requirements.",
    suggestion:
      "Use at least 8 characters with upper and lower case letters, a number and a symbol.",
  },
  "auth/requires-recent-login": {
    title: "Please Sign In Again",
    description:
      "This action needs a more recent sign-in for security reasons.",
    suggestion: "Sign out and back in, then try again.",
  },

  // Network/Connection errors
  "auth/network-request-failed": {
    title: "Connection Issue",
    description: "We couldn't connect to the internet.",
    suggestion: "Please check your connection and try again.",
    isNetworkError: true,
  },

  // Google sign-in specific errors
  "auth/popup-closed-by-user": {
    title: "Sign In Interrupted",
    description: "Google sign-in was canceled.",
    suggestion: "Please click the Google button again to continue.",
  },
  "auth/popup-blocked": {
    title: "Popup Blocked",
    description: "Your browser is blocking popups.",
    suggestion:
      "Please allow popups for this site in your browser settings and try again.",
  },
  "auth/cancelled-popup-request": {
    title: "Sign In Canceled",
    description: "Another sign in request may be in progress.",
    suggestion: "Please try again in a moment.",
  },

  // Phone auth errors (if needed in future)
  "auth/invalid-phone-number": {
    title: "Invalid Phone Number",
    description: "The phone number you entered is not valid.",
    suggestion: "Please enter a valid phone number in the correct format.",
  },
  "auth/missing-phone-number": {
    title: "Missing Phone Number",
    description: "No phone number was provided.",
    suggestion: "Please enter a phone number to continue.",
  },

  // Verification errors
  "auth/code-expired": {
    title: "Code Expired",
    description: "The verification code has expired.",
    suggestion: "Please request a new verification code and try again.",
  },
  "auth/invalid-verification-code": {
    title: "Invalid Verification Code",
    description: "The verification code you entered is not correct.",
    suggestion: "Please check your code and try again.",
  },
  "auth/missing-verification-code": {
    title: "Missing Verification Code",
    description: "No verification code was provided.",
    suggestion: "Please enter the verification code sent to you.",
  },

  // Other common errors
  "auth/operation-not-allowed": {
    title: "Operation Not Allowed",
    description: "This authentication method is not enabled for your account.",
    suggestion: "Please contact support or try a different sign-in method.",
  },
  "auth/credential-already-in-use": {
    title: "Account Already Linked",
    description: "This credential is already associated with another account.",
    suggestion: "Please sign in with the original account or unlink first.",
  },
  "auth/email-not-verified": {
    title: "Email Not Verified",
    description: "Your email address has not been verified.",
    suggestion: "Please check your email for a verification link.",
  },
  // Configuration failures: the request never reached the account check, so a
  // generic "unexpected error" would send people looking for the wrong cause.
  "auth/requests-from-referer-blocked": {
    title: "Sign-In Unavailable On This Address",
    description:
      "This site address is not authorised to sign in to Let's Stream.",
    suggestion:
      "Try signing in from the main site, or contact support if the problem continues.",
  },
  "auth/unauthorized-domain": {
    title: "Sign-In Unavailable On This Domain",
    description: "This domain is not authorised for sign-in.",
    suggestion:
      "Try signing in from the main site, or contact support if the problem continues.",
  },
  "auth/operation-not-supported-in-this-environment": {
    title: "Sign-In Not Supported Here",
    description: "This browser cannot complete that sign-in method.",
    suggestion: "Try a different browser, or sign in with email and password.",
  },
};

// Default error configuration for unknown errors
const DEFAULT_ERROR_CONFIG: AuthErrorConfig = {
  title: "Authentication Error",
  description: "An unexpected error occurred during authentication.",
  suggestion: "Please try again or contact support if the issue persists.",
};

/**
 * Firebase embeds the offending origin in the code, e.g.
 * `auth/requests-from-referer-http://localhost:5199/-are-blocked.`, so the
 * dynamic suffix has to be collapsed onto a stable key before lookup.
 */
const normalizeAuthErrorCode = (errorCode: string): string => {
  if (/^auth\/requests-from-referer-.*-are-blocked\.?$/.test(errorCode)) {
    return "auth/requests-from-referer-blocked";
  }
  return errorCode;
};

/**
 * Gets the appropriate error configuration based on the Firebase error code
 * @param errorCode The Firebase Auth error code
 * @returns The corresponding AuthErrorConfig object
 */
export const getAuthErrorConfig = (errorCode: string): AuthErrorConfig => {
  return (
    AUTH_ERROR_MESSAGES[normalizeAuthErrorCode(errorCode)] ||
    DEFAULT_ERROR_CONFIG
  );
};

/**
 * Checks if a specific error is a network error
 * @param errorCode The Firebase Auth error code
 * @returns Boolean indicating if the error is a network error
 */
export const isNetworkError = (errorCode: string): boolean => {
  const config = getAuthErrorConfig(errorCode);
  return config.isNetworkError || false;
};

/**
 * Formats an error message with title, description, and suggestion
 * @param errorCode The Firebase Auth error code
 * @returns Formatted error message object
 */
export const formatAuthError = (errorCode: string) => {
  const config = getAuthErrorConfig(errorCode);
  return {
    title: config.title,
    description: config.description,
    suggestion: config.suggestion,
  };
};
