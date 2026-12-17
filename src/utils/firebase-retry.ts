import { FirebaseError } from "firebase/app";
import { isNetworkError } from "@/utils/auth-errors";

/**
 * Retries a Firebase operation on transient network failures only.
 *
 * Extracted from the auth context so the auxiliary auth app can use the same
 * policy. Retrying a *credential* failure would lock accounts out faster (and
 * burns the rate-limit budget), so anything that is not
 * `auth/network-request-failed` is re-thrown immediately.
 */
export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000 // 1 second
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (
        error instanceof FirebaseError &&
        isNetworkError(error.code) &&
        attempt < maxRetries
      ) {
        const delay = initialDelay * Math.pow(2, attempt - 1); // Exponential backoff
        console.warn(
          `Network error during auth request, retrying in ${delay}ms (attempt ${attempt}/${maxRetries})`
        );
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw error;
      }
    }
  }
  throw new Error("Max retries reached");
}
