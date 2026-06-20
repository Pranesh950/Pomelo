import React, { useState, useRef } from "react";
import { X, Upload } from "lucide-react";
import { MicroCompany } from "../types";
import { collection, doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";

interface Props {
  micro: MicroCompany | null;
  onClose: () => void;
  onSave: (micro: MicroCompany) => void;
}

const emptyForm: Record<string, string> = {
  name: "",
  logoEmoji: "🚀",
  launchDate: "",
  status: "Active",
  founderTwitter: "",
  founderLinkedIn: "",
  founderGithub: "",
  oneSentencePitch: "",
  frontendBackend: "",
  databaseHosting: "",
  thirdPartyApis: "",
  pmfIndicators: "",
  launchHistory: "",
  distributionChannels: "",
  pricingModel: "",
  fundingType: "Self-Funded / Bootstrapped",
  screenshotImage: "",
};

export default function MicroCompanyForm({ micro, onClose, onSave }: Props) {
  const [form, setForm] = useState<Record<string, string>>(
    micro
      ? {
          name: micro.name,
          logoEmoji: micro.logoEmoji,
          launchDate: micro.launchDate,
          status: micro.status,
          founderTwitter: micro.founderTwitter,
          founderLinkedIn: micro.founderLinkedIn,
          founderGithub: micro.founderGithub,
          oneSentencePitch: micro.oneSentencePitch,
          frontendBackend: micro.frontendBackend,
          databaseHosting: micro.databaseHosting,
          thirdPartyApis: micro.thirdPartyApis,
          pmfIndicators: micro.pmfIndicators,
          launchHistory: micro.launchHistory,
          distributionChannels: micro.distributionChannels,
          pricingModel: micro.pricingModel,
          fundingType: micro.fundingType,
          screenshotImage: micro.screenshotImage || "",
        }
      : { ...emptyForm }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setForm(prev => ({ ...prev, screenshotImage: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Name is required");
      return;
    }
    setSaving(true);
    setError("");

    try {
      if (micro) {
        const updated: MicroCompany = {
          ...micro,
          name: form.name,
          logoEmoji: form.logoEmoji || "🚀",
          launchDate: form.launchDate || "",
          status: form.status || "Active",
          founderTwitter: form.founderTwitter || "",
          founderLinkedIn: form.founderLinkedIn || "",
          founderGithub: form.founderGithub || "",
          oneSentencePitch: form.oneSentencePitch || "",
          frontendBackend: form.frontendBackend || "",
          databaseHosting: form.databaseHosting || "",
          thirdPartyApis: form.thirdPartyApis || "",
          pmfIndicators: form.pmfIndicators || "",
          launchHistory: form.launchHistory || "",
          distributionChannels: form.distributionChannels || "",
          pricingModel: form.pricingModel || "",
          fundingType: form.fundingType || "Self-Funded / Bootstrapped",
          screenshotImage: form.screenshotImage || "",
          lastUpdated: new Date().toISOString(),
        };
        await setDoc(doc(db, "micro_companies", micro.id), updated);
        onSave(updated);
      } else {
        const mcName = form.name.trim();
        const mcId = mcName.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
        const created: MicroCompany = {
          id: mcId,
          name: mcName,
          logoEmoji: form.logoEmoji || "🚀",
          launchDate: form.launchDate || "",
          status: form.status || "Active",
          founderTwitter: form.founderTwitter || "",
          founderLinkedIn: form.founderLinkedIn || "",
          founderGithub: form.founderGithub || "",
          oneSentencePitch: form.oneSentencePitch || "",
          frontendBackend: form.frontendBackend || "",
          databaseHosting: form.databaseHosting || "",
          thirdPartyApis: form.thirdPartyApis || "",
          pmfIndicators: form.pmfIndicators || "",
          launchHistory: form.launchHistory || "",
          distributionChannels: form.distributionChannels || "",
          pricingModel: form.pricingModel || "",
          fundingType: form.fundingType || "Self-Funded / Bootstrapped",
          screenshotImage: form.screenshotImage || "",
          lastUpdated: new Date().toISOString(),
        };
        await setDoc(doc(db, "micro_companies", mcId), created);
        onSave(created);
      }
    } catch (err: any) {
      setError(err.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-12 bg-black/40 overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white border border-[#e0e0d8] shadow-lg">
        <div className="sticky top-0 bg-white border-b border-[#e0e0d8] px-6 py-3 flex items-center justify-between">
          <h2 className="font-mono text-[10px] font-bold tracking-widest uppercase">
            {micro ? "Edit Micro Company" : "Add Micro Company"}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-black cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded-sm border border-red-200 bg-red-50 p-3 text-xs text-red-700 font-mono">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">Name *</label>
              <input value={form.name} onChange={e => handleChange("name", e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
            </div>
            <div>
              <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">Emoji</label>
              <input value={form.logoEmoji} onChange={e => handleChange("logoEmoji", e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
            </div>
            <div>
              <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">Status</label>
              <input value={form.status} onChange={e => handleChange("status", e.target.value)} className="w-full mt-1 px-3 py-2 text-sm border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
            </div>
            <div>
              <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">Launch Date</label>
              <input value={form.launchDate} onChange={e => handleChange("launchDate", e.target.value)} placeholder="e.g. 2024-03" className="w-full mt-1 px-3 py-2 text-sm border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
            </div>
          </div>

          {/* Screenshot */}
          <div>
            <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">Screenshot</label>
            <div className="mt-1 flex items-center gap-3">
              {form.screenshotImage ? (
                <div className="relative">
                  <img src={form.screenshotImage} alt="Screenshot preview" className="h-20 w-36 object-cover rounded-sm border border-[#e0e0d8]" />
                  <button
                    type="button"
                    onClick={() => handleChange("screenshotImage", "")}
                    className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-red-500 text-white text-[8px] flex items-center justify-center hover:bg-red-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 border border-[#e0e0d8] rounded-sm text-[10px] font-mono text-gray-500 hover:text-black hover:border-black transition-all cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload Screenshot
                </button>
              )}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </div>
          </div>

          {/* Social Links */}
          <div>
            <h3 className="font-mono text-[9px] tracking-widest text-gray-400 uppercase font-bold mb-2">Founder Social Links</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">X/Twitter</label>
                <input value={form.founderTwitter} onChange={e => handleChange("founderTwitter", e.target.value)} placeholder="https://x.com/..." className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">LinkedIn</label>
                <input value={form.founderLinkedIn} onChange={e => handleChange("founderLinkedIn", e.target.value)} placeholder="https://linkedin.com/in/..." className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">GitHub</label>
                <input value={form.founderGithub} onChange={e => handleChange("founderGithub", e.target.value)} placeholder="https://github.com/..." className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
            </div>
          </div>

          <div>
            <label className="font-mono text-[9px] tracking-widest text-gray-500 uppercase font-bold">One-Sentence Pitch</label>
            <textarea value={form.oneSentencePitch} onChange={e => handleChange("oneSentencePitch", e.target.value)} rows={2} className="w-full mt-1 px-3 py-2 text-sm border border-[#e0e0d8] rounded-sm outline-none focus:border-black resize-none" />
          </div>

          <div>
            <h3 className="font-mono text-[9px] tracking-widest text-gray-400 uppercase font-bold mb-2">🛠️ Technical Architecture</h3>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Frontend/Backend</label>
                <input value={form.frontendBackend} onChange={e => handleChange("frontendBackend", e.target.value)} placeholder="Next.js, Tailwind, TypeScript" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Database & Hosting</label>
                <input value={form.databaseHosting} onChange={e => handleChange("databaseHosting", e.target.value)} placeholder="Supabase, Vercel" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Third-Party APIs</label>
                <input value={form.thirdPartyApis} onChange={e => handleChange("thirdPartyApis", e.target.value)} placeholder="Stripe, Resend, OpenAI" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-[9px] tracking-widest text-gray-400 uppercase font-bold mb-2">📈 Growth & Distribution</h3>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">PMF Indicators</label>
                <input value={form.pmfIndicators} onChange={e => handleChange("pmfIndicators", e.target.value)} placeholder="500+ users, 4.8 rating, 97% retention" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Launch History</label>
                <input value={form.launchHistory} onChange={e => handleChange("launchHistory", e.target.value)} placeholder="Product Hunt #3, HN front page" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Distribution Channels</label>
                <input value={form.distributionChannels} onChange={e => handleChange("distributionChannels", e.target.value)} placeholder="X, Indie Hackers, newsletter" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-[9px] tracking-widest text-gray-400 uppercase font-bold mb-2">💰 Monetization</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Pricing Model</label>
                <input value={form.pricingModel} onChange={e => handleChange("pricingModel", e.target.value)} placeholder="Freemium, $19/mo Pro" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
              <div>
                <label className="font-mono text-[8px] tracking-wider text-gray-400 uppercase">Funding Type</label>
                <input value={form.fundingType} onChange={e => handleChange("fundingType", e.target.value)} placeholder="Self-Funded / Bootstrapped" className="w-full mt-0.5 px-2 py-1.5 text-xs border border-[#e0e0d8] rounded-sm outline-none focus:border-black" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e0e0d8]">
            <button type="button" onClick={onClose} className="px-4 py-2 text-[10px] font-mono font-bold tracking-wider text-gray-500 hover:text-black transition-all cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 bg-black text-white rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase hover:bg-gray-900 transition-all cursor-pointer disabled:bg-gray-300 disabled:cursor-not-allowed">
              {saving ? "Saving..." : micro ? "Update" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
