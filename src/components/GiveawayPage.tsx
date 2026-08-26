import { ArrowRight, Check, Gift, Mail, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { SIGNUP_URL, SUBSTACK_URL } from "./AuthPages";

const benefits = [
  "Everything in Pro, free for life: no ads and uninterrupted access to the research platform",
  "API access for building workflows and bringing StartupWiki research into your own tools",
  "Save and export research as PDF and CSV files for offline reading, analysis, and sharing",
  "An AI assistant is coming soon to help you search, understand, and act on startup research",
  "Deep, AI-researched profiles of startups across AI, biotech, fintech, climate, cybersecurity, and more",
  "Funding, financial, market, competitive, leadership, and risk context brought together in one readable profile",
  "A growing directory built for investor research, competitive intelligence, and discovering what is being built next",
  "Fresh profiles and practical startup analysis added as the community suggests companies worth tracking",
];

export default function GiveawayPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 md:py-20 lg:px-8">
      <Link
        to="/"
        className="mb-10 inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 hover:text-black hover:underline"
      >
        <ArrowRight className="h-3 w-3 rotate-180" aria-hidden="true" />
        Back to directory
      </Link>

      <section className="border-b border-[#e0e0d8] pb-12">
        <div className="mb-5 inline-flex items-center gap-2 border border-[#e0e0d8] bg-white px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-600">
          <Gift className="h-3.5 w-3.5 text-black" aria-hidden="true" />
          Limited-time giveaway
        </div>
        <h1 className="max-w-3xl font-sans text-4xl font-black leading-[0.98] tracking-tight text-black sm:text-6xl">
          Free lifetime Pro subscriptions to StartupWiki.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-gray-700 sm:text-lg">
          We are giving away lifetime Pro subscriptions for a limited period. Subscribe to the StartupWiki Substack to get the magic sign-up link and keep access to the research platform as it grows.
        </p>
        <a
          href={SUBSTACK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-8 inline-flex items-center justify-center gap-2 rounded-sm bg-black px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors hover:bg-gray-800"
        >
          Subscribe to get the magic link
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        <p className="mt-3 text-[10px] font-mono text-gray-400">
          Free to subscribe · startupwiki.substack.com
        </p>
      </section>

      <section className="grid gap-10 border-b border-[#e0e0d8] py-12 md:grid-cols-[1fr_1.2fr] md:gap-16">
        <div>
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500">Why join now</p>
          <h2 className="mt-3 font-sans text-2xl font-black tracking-tight text-black sm:text-3xl">
            Research that helps you see the market earlier.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-gray-600">Lifetime Pro is built for serious research: useful exports, programmable access, a clean reading experience, and more intelligent tools on the way.</p>
        </div>
        <div className="space-y-5">
          {benefits.map((benefit) => (
            <div key={benefit} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black text-white">
                <Check className="h-3 w-3" aria-hidden="true" />
              </span>
              <p className="text-sm leading-relaxed text-gray-700">{benefit}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border-2 border-black bg-[#f1eadb] p-5">
          <h3 className="text-sm font-bold text-black">Pro, for life</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-700">Keep the full experience without ads, including API access and research exports.</p>
        </div>
        <div className="border border-[#e0e0d8] bg-white p-5">
          <h3 className="text-sm font-bold text-black">Export your work</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">Save profiles and research as PDF or CSV whenever you need to read, analyze, or share them.</p>
        </div>
        <div className="border border-[#e0e0d8] bg-white p-5">
          <h3 className="text-sm font-bold text-black">Build with the API</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">Connect StartupWiki data to your own research workflows with Pro API access.</p>
        </div>
        <div className="border border-[#e0e0d8] bg-white p-5">
          <h3 className="text-sm font-bold text-black">AI assistant soon</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">A forthcoming AI assistant will make exploring startup intelligence faster and more useful.</p>
        </div>
      </section>

      <section className="grid gap-4 pb-12 sm:grid-cols-3">
        <div className="border border-[#e0e0d8] bg-white p-5">
          <Search className="h-5 w-5 text-black" aria-hidden="true" />
          <h3 className="mt-4 text-sm font-bold text-black">Find signal</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">Search across a curated directory of companies and sectors without stitching together scattered sources.</p>
        </div>
        <div className="border border-[#e0e0d8] bg-white p-5">
          <ShieldCheck className="h-5 w-5 text-black" aria-hidden="true" />
          <h3 className="mt-4 text-sm font-bold text-black">Understand context</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">Read structured analysis that separates company facts, market context, competitors, and open questions.</p>
        </div>
        <div className="border border-[#e0e0d8] bg-white p-5">
          <Sparkles className="h-5 w-5 text-black" aria-hidden="true" />
          <h3 className="mt-4 text-sm font-bold text-black">Stay close to the build</h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">Follow new profiles, editorial thinking, and product updates through the Substack community.</p>
        </div>
      </section>

      <section className="border-t border-[#e0e0d8] pt-12">
        <div className="max-w-2xl">
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500">How to claim it</p>
          <h2 className="mt-3 font-sans text-2xl font-black tracking-tight text-black">Three steps. No payment details.</h2>
          <div className="mt-6 space-y-4">
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-black text-xs font-bold text-white">1</span>
              <p className="text-sm leading-relaxed text-gray-700"><strong className="text-black">Subscribe to the Substack.</strong> It is where we share research notes, new profiles, and the giveaway access link.</p>
            </div>
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-black text-xs font-bold text-white">2</span>
              <p className="text-sm leading-relaxed text-gray-700"><strong className="text-black">Open the welcome email.</strong> Use the magic sign-up link inside to create your StartupWiki account.</p>
            </div>
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-black text-xs font-bold text-white">3</span>
              <p className="text-sm leading-relaxed text-gray-700"><strong className="text-black">Explore with Pro access.</strong> The lifetime giveaway is available while this limited promotion lasts.</p>
            </div>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a
            href={SUBSTACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-sm bg-black px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors hover:bg-gray-800"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            Subscribe on Substack
          </a>
          <Link to={SIGNUP_URL} className="text-xs font-mono font-bold uppercase tracking-wider text-gray-600 underline underline-offset-2 hover:text-black">
            Already subscribed? Sign up <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
