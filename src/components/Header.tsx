"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import {
  BarChart3,
  CreditCard,
  GitCompare,
  Target,
  Wallet,
} from "lucide-react";
import { SignInButton, SignedIn, SignedOut, UserButton } from "@clerk/nextjs";

const navigation = [
  { name: "Dashboard", href: "/", icon: BarChart3 },
  { name: "Transactions", href: "/transactions", icon: CreditCard },
  { name: "Compare", href: "/compare", icon: GitCompare },
  { name: "Budgets", href: "/budgets", icon: Target },
  { name: "Cards", href: "/accounts", icon: Wallet },
];

export default function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-canvas/85 backdrop-blur-md">
      <Container>
        <div className="flex h-16 items-center justify-between gap-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary-ink">
              <Wallet className="h-4 w-4 text-surface" strokeWidth={2.2} />
            </span>
            <span className="font-display text-lg text-ink">
              Het&rsquo;s Expenses
            </span>
          </Link>

          <SignedIn>
            {/* Desktop nav. Active state is an ochre underline rather than a
                filled pill — quieter, and it reads as a rule on paper. */}
            <nav className="hidden items-center gap-1 md:flex">
              {navigation.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cnNav(isActive)}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>
          </SignedIn>

          <div className="flex shrink-0 items-center gap-3">
            <SignedOut>
              <SignInButton mode="modal">
                <Button variant="outline" size="sm">
                  Sign in
                </Button>
              </SignInButton>
            </SignedOut>
            <SignedIn>
              <UserButton />
            </SignedIn>
          </div>
        </div>

        {/* Below md the nav becomes a scrollable rail. Previously the only
            mobile control was a hamburger with no handler, so small screens
            had no navigation at all. */}
        <SignedIn>
          <nav className="scrollbar-thin -mx-5 flex items-center gap-1 overflow-x-auto px-5 pb-2 md:hidden">
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cnNav(isActive) + " shrink-0"}
                >
                  <Icon className="h-4 w-4" strokeWidth={2} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </SignedIn>
      </Container>
    </header>
  );
}

function cnNav(isActive: boolean) {
  return [
    "relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
    "after:absolute after:inset-x-3 after:-bottom-px after:h-px after:transition-colors",
    isActive
      ? "text-ink after:bg-primary"
      : "text-ink-muted hover:text-ink hover:bg-surface-sunken after:bg-transparent",
  ].join(" ");
}
