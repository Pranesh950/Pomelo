import { Link } from "react-router-dom";
import { KeyRound, Mail, CheckSquare, PartyPopper } from "lucide-react";

export const SUBSTACK_URL = "https://startupwiki.substack.com";

export function SubscribePage() {
  return (
    <div className="py-12 md:py-20 max-w-md mx-auto px-4 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
        <Mail className="h-5 w-5 text-black" />
      </div>
      <h1 className="font-sans text-3xl font-black tracking-tight text-black leading-none">
        Get Free Lifetime Access
      </h1>
      <p className="mt-4 text-sm font-sans text-gray-600 leading-relaxed">
        StartupWiki normally requires a subscription — but we&apos;re giving away{" "}
        <span className="font-bold text-black">free lifetime access</span> to our early supporters.
      </p>

      <div className="mt-8 space-y-3 text-left border border-[#e0e0d8] rounded-sm p-4 bg-white">
        {[
          "Subscribe to the StartupWiki Substack (it's free)",
          "Your welcome email includes your magic signup link",
          "Enjoy free lifetime Pro access to StartupWiki",
        ].map((step, i) => (
          <div key={i} className="flex items-start gap-2.5 text-xs font-sans text-gray-600">
            <CheckSquare className="h-3.5 w-3.5 mt-0.5 text-black shrink-0" />
            <span>
              <span className="font-mono text-[10px] font-bold text-gray-400 mr-1.5">{i + 1}.</span>
              {step}
            </span>
          </div>
        ))}
      </div>

      <a
        href={SUBSTACK_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 block w-full rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold tracking-wider uppercase text-white hover:bg-gray-800 transition-colors"
      >
        Subscribe on Substack →
      </a>
      <p className="mt-3 text-[10px] font-mono text-gray-400">
        startupwiki.substack.com
      </p>

      <p className="mt-6 text-xs font-sans text-gray-500">
        Already have an account?{" "}
        <Link to="/login" className="font-bold text-black hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}

interface LoginPageProps {
  onSignIn: () => void;
}
export function LoginPage({ onSignIn }: LoginPageProps) {
  return (
    <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
        <KeyRound className="h-5 w-5 text-black" />
      </div>
      <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
        Log in to StartupWiki
      </h1>
      <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
        Welcome back! Use your existing account to log in.
      </p>

      <button
        onClick={onSignIn}
        className="mt-8 w-full flex items-center justify-center gap-2 rounded-sm bg-black py-3 px-4 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all cursor-pointer"
      >
        LOG IN WITH GOOGLE
      </button>

      <div className="mt-8 pt-5 border-t border-[#e0e0d8]">
        <p className="text-xs font-sans text-gray-500">
          Don&apos;t have an account yet?{" "}
          <Link to="/subscribe" className="font-bold text-black hover:underline">
            Sign up instead
          </Link>
        </p>
        <p className="mt-2 text-[10px] font-mono text-gray-400 leading-relaxed">
          Signup is via our Substack — subscribe for free and receive a magic
          link with lifetime Pro access.
        </p>
      </div>
    </div>
  );
}

export type InviteStatus = "idle" | "checking" | "valid" | "invalid";

interface SignupPageProps {
  status: InviteStatus;
  onSignUp: () => void;
}

export function SignupPage({ status, onSignUp }: SignupPageProps) {
  if (status === "checking" || status === "idle") {
    return (
      <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
        <div className="mx-auto mb-4 h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-black"></div>
        <p className="text-xs font-mono uppercase tracking-wider text-gray-400">Validating your link...</p>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className="py-12 md:py-20 max-w-md mx-auto px-4 text-center">
        <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
          This signup link isn&apos;t valid
        </h1>
        <p className="mt-4 text-xs font-sans text-gray-500 leading-relaxed">
          The link may have been rotated or mistyped. Subscribe to our Substack to get
          a working magic signup link with free lifetime Pro access.
        </p>
        <a
          href={SUBSTACK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-block w-full rounded-sm bg-black px-4 py-3 text-xs font-mono font-bold tracking-wider uppercase text-white hover:bg-gray-800 transition-colors"
        >
          Subscribe on Substack →
        </a>
      </div>
    );
  }

  return (
    <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
        <PartyPopper className="h-5 w-5 text-black" />
      </div>
      <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
        Free lifetime access unlocked!
      </h1>
      <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
        Your Substack subscription pays off. Create your account below to claim
        your free lifetime Pro access to StartupWiki.
      </p>
      <button
        onClick={onSignUp}
        className="mt-8 w-full flex items-center justify-center gap-2 rounded-sm bg-black py-3 px-4 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all cursor-pointer"
      >
        CREATE ACCOUNT WITH GOOGLE
      </button>
      <p className="mt-4 text-[10px] font-mono text-gray-400">
        Already have an account?{" "}
        <Link to="/login" className="font-bold text-gray-600 hover:underline">
          Log in instead
        </Link>
      </p>
    </div>
  );
}
