import React, { useState } from "react";
import { X, Upload, CheckSquare, Key, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { User } from "firebase/auth";

interface Props {
  onClose: () => void;
  onSubmitSuccess: () => void;
  currentUser: User | null;
  onSignIn: () => void;
}

const emptyForm = {
  name: "",
  logoEmoji: "🚀",
  oneSentencePitch: "",
  frontendBackend: "",
  databaseHosting: "",
  thirdPartyApis: "",
  pricingModel: "",
  fundingType: "Self-Funded / Bootstrapped",
  founderTwitter: "",
  founderLinkedIn: "",
  founderGithub: "",
  screenshotImage: "",
};

export default function MicroBusinessSubmissionForm({ onClose, onSubmitSuccess, currentUser, onSignIn }: Props) {
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setForm(prev => ({ ...prev, screenshotImage: ev.target?.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Business name is required");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const res = await fetch("/api/micro-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          submittedBy: currentUser?.uid || "",
          submitterEmail: currentUser?.email || "",
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Submission failed");
      }

      setSubmitted(true);
    } catch (err: any) {
      setError(err.message || "Failed to submit");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/30 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, x: 100 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 100 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="relative flex h-full w-full max-w-xl flex-col bg-[#f6f6ef] p-6 shadow-2xl border-l border-[#e0e0d8] md:p-8"
      >
        <div className="flex items-center justify-between border-b border-[#e0e0d8] pb-4">
          <div>
            <h2 className="font-sans text-xl font-bold tracking-tight text-[#1a1a1a]">
              Add Your Micro Business
            </h2>
            <p className="mt-1 text-[9px] text-gray-500 tracking-widest font-mono font-bold uppercase">
              INDIE PROJECTS & SMALL SAAS TOOLS
            </p>
          </div>
          <button onClick={onClose} disabled={saving} className="rounded-sm p-1 text-gray-500 hover:bg-[#e0e0d8] hover:text-black transition-colors cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-6 pr-1">
          {submitted ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="rounded-sm bg-white p-4 border border-[#e0e0d8] flex items-center justify-center mb-6">
                <CheckSquare className="h-8 w-8 text-[#111111]" />
              </div>
              <h3 className="font-sans text-base font-bold text-[#1a1a1a] tracking-tight">Application Submitted!</h3>
              <p className="mt-2 text-xs text-gray-500 max-w-sm leading-relaxed font-sans">
                Your micro business has been submitted for review. We'll notify you once it's approved and added to the directory.
              </p>
              <div className="mt-8 space-y-4 w-full max-w-xs mx-auto">
                <button onClick={onClose} className="w-full flex items-center justify-center gap-2 rounded-sm border border-[#e0e0d8] bg-white py-3 text-xs font-mono font-bold tracking-wider text-gray-600 hover:bg-gray-100 active:scale-95 transition-all duration-200 cursor-pointer">
                  CLOSE
                </button>
              </div>
            </div>
          ) : !currentUser ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <div className="rounded-sm bg-white p-4 border border-[#e0e0d8] flex items-center justify-center mb-6">
                <ShieldCheck className="h-8 w-8 text-[#111111]" />
              </div>
              <h3 className="font-sans text-base font-bold text-[#1a1a1a] tracking-tight">Account Required</h3>
              <p className="mt-2 text-xs text-gray-500 max-w-sm leading-relaxed font-sans">
                Please sign in with Google to submit your micro business. This helps us maintain quality and prevents spam.
              </p>
              <div className="mt-8 space-y-4 w-full max-w-xs mx-auto">
                <button onClick={onSignIn} className="w-full flex items-center justify-center gap-2 rounded-sm bg-black py-3 text-xs font-mono font-bold tracking-wider text-white hover:bg-gray-900 active:scale-95 transition-all cursor-pointer">
                  <Key className="h-4 w-4 text-white" />
                  AUTHENTICATE WITH GOOGLE
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-sm border border-red-200 bg-red-50 p-3 text-xs text-red-700 font-mono">{error}</div>
              )}

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">
                  Business Name <span className="text-[#111111]">*</span>
                </label>
                <input
                  value={form.name}
                  onChange={e => handleChange("name", e.target.value)}
                  placeholder="e.g. MyMicroApp"
                  className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm text-[#1a1a1a] placeholder-gray-400 outline-none focus:border-black transition-all font-sans"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Emoji</label>
                  <input value={form.logoEmoji} onChange={e => handleChange("logoEmoji", e.target.value)} className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Funding Type</label>
                  <input value={form.fundingType} onChange={e => handleChange("fundingType", e.target.value)} placeholder="Self-Funded / Bootstrapped" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">One-Sentence Pitch</label>
                <textarea value={form.oneSentencePitch} onChange={e => handleChange("oneSentencePitch", e.target.value)} rows={2} placeholder="What does your micro business do?" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all resize-none font-sans" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Frontend / Backend</label>
                  <input value={form.frontendBackend} onChange={e => handleChange("frontendBackend", e.target.value)} placeholder="Next.js, Tailwind, TypeScript" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Database & Hosting</label>
                  <input value={form.databaseHosting} onChange={e => handleChange("databaseHosting", e.target.value)} placeholder="Supabase, Vercel" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Third-Party APIs</label>
                <input value={form.thirdPartyApis} onChange={e => handleChange("thirdPartyApis", e.target.value)} placeholder="Stripe, Resend, OpenAI" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block">Pricing Model</label>
                <input value={form.pricingModel} onChange={e => handleChange("pricingModel", e.target.value)} placeholder="Freemium, $19/mo Pro" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-3 py-2.5 text-sm outline-none focus:border-black transition-all" />
              </div>

              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block mb-1">Founder Social Links</label>
                <div className="grid grid-cols-3 gap-3">
                  <input value={form.founderTwitter} onChange={e => handleChange("founderTwitter", e.target.value)} placeholder="X/Twitter URL" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-2 py-1.5 text-xs outline-none focus:border-black transition-all" />
                  <input value={form.founderLinkedIn} onChange={e => handleChange("founderLinkedIn", e.target.value)} placeholder="LinkedIn URL" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-2 py-1.5 text-xs outline-none focus:border-black transition-all" />
                  <input value={form.founderGithub} onChange={e => handleChange("founderGithub", e.target.value)} placeholder="GitHub URL" className="w-full rounded-sm border border-[#e0e0d8] bg-white px-2 py-1.5 text-xs outline-none focus:border-black transition-all" />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 block mb-1">Screenshot</label>
                <div className="flex items-center gap-3">
                  {form.screenshotImage ? (
                    <div className="relative">
                      <img src={form.screenshotImage} alt="Preview" className="h-20 w-36 object-cover rounded-sm border border-[#e0e0d8]" />
                      <button type="button" onClick={() => handleChange("screenshotImage", "")} className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-red-500 text-white text-[8px] flex items-center justify-center hover:bg-red-600 cursor-pointer">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 px-4 py-2 border border-[#e0e0d8] rounded-sm text-[10px] font-mono text-gray-500 hover:text-black hover:border-black transition-all cursor-pointer">
                      <Upload className="h-3.5 w-3.5" /> Upload Screenshot
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e0e0d8]">
                <button type="button" onClick={onClose} className="px-4 py-2 text-[10px] font-mono font-bold tracking-wider text-gray-500 hover:text-black transition-all cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-black text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase hover:bg-gray-900 transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed">
                  {saving ? "Submitting..." : "Submit Application"}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
