import "server-only";
import { Configuration, PlaidApi, PlaidEnvironments } from "plaid";

const configuration = new Configuration({
  basePath:
    PlaidEnvironments[
      (process.env.PLAID_ENV as keyof typeof PlaidEnvironments) || "sandbox"
    ],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID!,
      "PLAID-SECRET": process.env.PLAID_SECRET!,
    },
  },
});

export const plaidClient = new PlaidApi(configuration);

/** Plaid's error_code from a failed SDK call (axios error), if there is one. */
export function plaidErrorCode(error: unknown): string | undefined {
  const data = (error as { response?: { data?: { error_code?: unknown } } })
    ?.response?.data;
  return typeof data?.error_code === "string" ? data.error_code : undefined;
}

/** A log/UI-safe message for a failed Plaid call. Never includes tokens. */
export function plaidErrorMessage(error: unknown): string {
  const data = (
    error as {
      response?: { data?: { error_code?: string; error_message?: string } };
    }
  )?.response?.data;
  if (data?.error_code) {
    return `${data.error_code}: ${data.error_message ?? "Plaid request failed"}`;
  }
  return error instanceof Error ? error.message : "Unknown error";
}
