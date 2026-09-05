import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, KeyRound, Mail } from "lucide-react";
import { User } from "firebase/auth";

export const SIGNUP_KEY = "d8f5ba373f651964ebc7facdb6bea0000df41b40f09c79dc";
export const SIGNUP_URL = `/signup?key=${SIGNUP_KEY}`;

const SUBSTACK_URL = "https://startupwiki.substack.com";
// After the newsletter ask has been answered once in this browser, don't nag again.
const NEWSLETTER_ASK_KEY = "startupwiki:newsletterAskDone:v1";

function localStorageFlagSet(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function setLocalStorageFlag(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // localStorage may be disabled — the ask then just shows once per session.
  }
}

const PRIMARY_BUTTON =
  "inline-flex w-full items-center justify-center gap-2 rounded-sm bg-black px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[2px_2px_0_#cfcfc5] transition-all hover:-translate-y-0.5 hover:bg-gray-800 active:translate-y-px active:shadow-none cursor-pointer";
const GHOST_BUTTON =
  "inline-flex w-full items-center justify-center gap-2 rounded-sm border border-[#cfcfc5] bg-white px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-gray-600 shadow-[2px_2px_0_#e5e5dc] transition-all hover:-translate-y-0.5 hover:border-black hover:text-black active:translate-y-px active:shadow-none cursor-pointer";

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

      <div className="mt-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#e0e0d8]" />
        <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">or</span>
        <span className="h-px flex-1 bg-[#e0e0d8]" />
      </div>

      <Link
        to={SIGNUP_URL}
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
}

export function SignupPage({ onSignIn, currentUser }: SignupPageProps) {
  const navigate = useNavigate();
  const [wantsNewsletter, setWantsNewsletter] = useState(false);

  // ── Account created — the newsletter ask comes next ──────────────────────
  if (currentUser) {
    // Already asked (or skipped) in this browser: don't trap returning users.
    if (localStorageFlagSet(NEWSLETTER_ASK_KEY)) {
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

    // The ask itself — pitch the newsletter before showing the embed.
    if (!wantsNewsletter) {
      return (
        <div className="py-12 md:py-20 max-w-xl mx-auto px-4">
          <div className="text-center">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
              <Mail className="h-5 w-5 text-black" />
            </div>
            <h1 className="font-sans text-3xl font-black tracking-tight text-black leading-none">
              Want the StartupWiki newsletter?
            </h1>
            <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
              Two posts a week, straight to your inbox. No spam — just the startups
              and market moves worth your time.
            </p>
          </div>

          <div className="mt-8 space-y-3 text-left">
            <div className="border border-[#e0e0d8] bg-white p-4 shadow-[2px_2px_0_#e5e5dc]">
              <p className="text-[9px] font-mono font-bold uppercase tracking-widest text-[#8a641f]">
                Tuesday · The short brief
              </p>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                A quick breakdown of cool projects we found, fresh funding rounds,
                and the big tech news worth knowing.
              </p>
            </div>
            <div className="border border-[#e0e0d8] bg-white p-4 shadow-[2px_2px_0_#e5e5dc]">
              <p className="text-[9px] font-mono font-bold uppercase tracking-widest text-[#8a641f]">
                Thursday · The deep dive
              </p>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                A longer read with industry breakdowns, practical tips for founders,
                and interviews.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2">
            <button onClick={() => setWantsNewsletter(true)} className={PRIMARY_BUTTON}>
              Yes, subscribe
            </button>
            <button
              onClick={() => {
                setLocalStorageFlag(NEWSLETTER_ASK_KEY);
                navigate("/launch/submit");
              }}
              className={GHOST_BUTTON}
            >
              No thanks, skip for now
            </button>
            <p className="mt-4 text-[10px] font-mono uppercase tracking-wider text-gray-400">
              Or <Link to="/" className="text-gray-600 hover:text-black hover:underline">go to the homepage</Link>
            </p>
          </div>
        </div>
      );
    }

    // They said yes — embedded Substack subscribe box + link out.
    return (
      <div className="py-12 md:py-20 max-w-xl mx-auto px-4">
        <div className="text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
            <Mail className="h-5 w-5 text-black" />
          </div>
          <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
            One last step — pick your inbox
          </h1>
          <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
            Enter your email below to get the Tuesday brief and Thursday deep dive.
            Or browse past posts on Substack first — either way works.
          </p>
        </div>

        <div className="mt-8 overflow-hidden rounded-sm border border-[#e0e0d8] bg-white">
          <iframe
            src="https://startupwiki.substack.com/embed"
            width="480"
            height="320"
            style={{ border: "1px solid #EEE", background: "white" }}
            frameBorder="0"
            scrolling="no"
            title="Subscribe on Substack"
            className="block w-full max-w-[480px]"
          />
        </div>

        <p className="mt-3 text-center text-[10px] font-mono text-gray-400">
          You can also check it out on Substack — read past posts before subscribing.
        </p>
        <a
          href={SUBSTACK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-black hover:underline"
        >
          Check it out on Substack <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </a>

        <Link
          to="/launch/submit"
          onClick={() => setLocalStorageFlag(NEWSLETTER_ASK_KEY)}
          className={`${GHOST_BUTTON} mt-6`}
        >
          I&apos;ll subscribe later — back to my submission
        </Link>
        <p className="mt-4 text-center text-[10px] font-mono uppercase tracking-wider text-gray-400">
          Or <Link to="/" className="text-gray-600 hover:text-black hover:underline">go to the homepage</Link>
        </p>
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
        <Link to="/login" className="font-bold text-black hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
