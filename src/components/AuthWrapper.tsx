"use client";

import { SignedIn, SignedOut } from "@clerk/nextjs";
import { ReactNode } from "react";

interface AuthWrapperProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export default function AuthWrapper({ children, fallback }: AuthWrapperProps) {
  return (
    <>
      <SignedIn>{children}</SignedIn>
      <SignedOut>
        {fallback || (
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center">
              <h1 className="font-display text-2xl text-ink mb-4">
                Het&apos;s Expenses
              </h1>
              <p className="text-ink-muted mb-6">Sign in to continue.</p>
            </div>
          </div>
        )}
      </SignedOut>
    </>
  );
}
