import { SignIn } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerkAppearance";

export default function SignInPage() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="font-display text-[2.5rem] leading-[1.1] text-ink">
            Het&rsquo;s Expenses
          </h1>
          <p className="mt-2 text-ink-muted">Every charge, in one place.</p>
        </div>
        <SignIn appearance={clerkAppearance} />
      </div>
    </div>
  );
}
