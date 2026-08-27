import { Link } from "react-router-dom";
import { KeyRound } from "lucide-react";

export const SIGNUP_KEY = "d8f5ba373f651964ebc7facdb6bea0000df41b40f09c79dc";
export const SIGNUP_URL = `/signup?key=${SIGNUP_KEY}`;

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


    </div>
  );
}

export function SignupPage({ onSignIn }: LoginPageProps) {
  return (
    <div className="py-12 md:py-20 max-w-sm mx-auto px-4 text-center">
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-sm bg-[#f6f6ef] border border-[#e0e0d8]">
        <KeyRound className="h-5 w-5 text-black" />
      </div>
      <h1 className="font-sans text-2xl font-black tracking-tight text-black leading-none">
        Create your StartupWiki account
      </h1>
      <p className="mt-3 text-xs font-sans text-gray-500 leading-relaxed">
        You’re almost there. Sign in with Google to create your account and start exploring.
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
