import type { Appearance } from "@clerk/shared/types";

/**
 * Clerk renders its own chrome, so without this the sign-in card and the user
 * menu arrive in Clerk's default blue and sit inside a bone-and-ochre app
 * looking like a different product. Values mirror src/app/globals.css.
 */
export const clerkAppearance: Appearance = {
  variables: {
    colorPrimary: "#96601F", // primary-ink — passes AA under white label text
    colorBackground: "#FFFDF8", // surface
    colorText: "#2A2621", // ink
    colorTextSecondary: "#6E6558", // ink-muted
    colorInputBackground: "#FFFDF8",
    colorInputText: "#2A2621",
    colorDanger: "#B04A2F", // negative
    colorSuccess: "#435C33", // positive-ink
    colorWarning: "#8A6510", // warning-ink
    borderRadius: "0.75rem", // the control radius
    fontFamily: "var(--font-sans)",
  },
  elements: {
    rootBox: "mx-auto w-full",
    card: "bg-surface border border-border shadow-soft rounded-2xl",
    headerTitle: "font-display text-ink",
    headerSubtitle: "text-ink-muted",
    formButtonPrimary:
      "bg-primary-ink hover:bg-primary-700 text-surface normal-case font-medium shadow-soft",
    formFieldInput: "border-border-input bg-surface text-ink",
    footerActionLink: "text-primary-ink hover:text-primary-700",
    dividerLine: "bg-border",
    dividerText: "text-ink-subtle",
    socialButtonsBlockButton:
      "border-border-strong text-ink hover:bg-surface-sunken",
  },
};
