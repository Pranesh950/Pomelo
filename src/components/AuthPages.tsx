import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, KeyRound, Loader2 } from "lucide-react";
import { User } from "firebase/auth";

export const SIGNUP_KEY = "d8f5ba373f651964ebc7facdb6bea0000df41b40f09c79dc";
export const SIGNUP_URL = `/signup?key=${SIGNUP_KEY}`;

const PRIMARY_BUTTON =
  "inline-flex w-full items-center justify-center gap-2 rounded-sm bg-black px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[2px_2px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 active:translate-y-px active:shadow-none cursor-pointer";

interface LoginPageProps {
  onSignIn: () => void;
  // Where the visitor was heading before auth — carried onto the sign-up link so
  // switching between log in and sign up never loses the destination.
  returnPath?: string;
}
export function LoginPage({ onSignIn, returnPath = "/" }: LoginPageProps) {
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

      <div className="mt-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#e0e0d8]" />
        <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">or</span>
        <span className="h-px flex-1 bg-[#e0e0d8]" />
      </div>

      <Link
        to={SIGNUP_URL}
        state={{ from: returnPath }}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-sm border border-[#cfcfc5] bg-white px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] transition-all hover:-translate-y-0.5 hover:border-black hover:text-black active:translate-y-px active:shadow-none cursor-pointer"
      >
        Sign up
      </Link>
    </div>
  );
}

interface SignupPageProps {
  onSignIn: () => void;
  currentUser: User | null;
  returnPath?: string;
}

export function SignupPage({ onSignIn, currentUser, returnPath = "/" }: SignupPageProps) {
  const navigate = useNavigate();

  // Signing up on the way somewhere (e.g. the launch submission form) should drop
  // the visitor straight there instead of parking them on a welcome screen.
  useEffect(() => {
    if (currentUser && returnPath && returnPath !== "/") {
      navigate(returnPath, { replace: true });
    }
  }, [currentUser, returnPath, navigate]);

  // ── Account created mid-flow — continue on to where they were headed ────
  if (currentUser && returnPath !== "/") {
    return (
      <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-black text-white">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
          You&apos;re all set
        </h1>
        <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
          Taking you to your submission…
        </p>
      </div>
    );
  }

  // ── Account created — done, straight to the content ──────────────────────
  if (currentUser) {
    return (
      <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-black text-white">
          <Check className="h-5 w-5" />
        </div>
        <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
          Welcome to StartupWiki
        </h1>
        <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
          Your account is ready. Head into the directory to explore AI-researched
          startup profiles, funding data, and industry breakdowns.
        </p>
        <Link to="/launch/submit" className={`${PRIMARY_BUTTON} mt-8`}>
          Back to your submission
        </Link>
        <Link to="/" className="mt-4 inline-block text-[10px] font-mono uppercase tracking-wider text-gray-400 hover:text-black hover:underline">
          Go to the homepage
        </Link>
      </div>
    );
  }

  // ── Not signed in yet — the sign-up form ─────────────────────────────────
  return (
    <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
        <KeyRound className="h-5 w-5 text-black" />
      </div>
      <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
        Create your StartupWiki account
      </h1>
      <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
        You&apos;re almost there. Sign in with Google to create your account and start exploring.
      </p>

      <button
        onClick={onSignIn}
        className="mt-8 w-full flex items-center justify-center gap-2 rounded-sm bg-black py-3 px-4 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all cursor-pointer"
      >
        SIGN UP WITH GOOGLE
      </button>

      <p className="mt-6 text-xs font-sans text-gray-500">
        Already have an account?{" "}
        <Link to="/login" state={{ from: returnPath }} className="font-bold text-black hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
