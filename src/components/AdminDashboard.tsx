/// <reference types="vite/client" />
import { useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { marked } from "marked";

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [slug, setSlug] = useState("");
  const [content, setContent] = useState("");
  const [draft, setDraft] = useState(true);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);

  if (!import.meta.env.DEV) {
    return (
      <div className="py-20 max-w-3xl mx-auto px-4 text-center">
        <h1 className="font-sans text-2xl font-black text-black mb-4">Not Available</h1>
        <p className="text-sm text-gray-500 font-mono mb-6">The admin dashboard is only available in development mode.</p>
        <button onClick={() => navigate("/")} className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 hover:text-black cursor-pointer">
          ← Back to Home
        </button>
      </div>
    );
  }

  const handleSlugChange = (val: string) => {
    setSlug(val.toLowerCase().replace(/[^a-z0-9-]/g, ""));
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await fetch("/api/blog/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (data.url) {
        setContent((prev) => prev + `\n![${file.name}](${data.url})\n`);
      }
      setMessage("Image uploaded.");
    } catch {
      setMessage("Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!title || !slug || !content) {
      setMessage("Title, slug, and content are required.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/blog/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, slug, content, draft }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage("Post saved! View it at /blog/" + data.slug);
        setTitle("");
        setDescription("");
        setSlug("");
        setContent("");
        setDraft(true);
      } else {
        setMessage("Error: " + (data.error || "Unknown error"));
      }
    } catch {
      setMessage("Failed to save post.");
    } finally {
      setSaving(false);
    }
  };

  const previewHtml = preview ? marked(content) : "";

  return (
    <div className="py-12 md:py-16 max-w-4xl mx-auto px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-sans text-3xl font-black tracking-tight text-black">Admin Dashboard</h1>
          <p className="text-[10px] font-mono text-gray-400 uppercase tracking-wider mt-1">Local-only blog editor</p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/blog"
            className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 hover:text-black transition-colors"
          >
            View Blog →
          </a>
        </div>
      </div>

      <div className="bg-white border border-[#e0e0d8] rounded-sm p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 mb-1.5">Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title"
              className="w-full border border-[#e0e0d8] rounded-sm px-3 py-2 text-sm outline-none focus:border-black transition-colors"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 mb-1.5">Slug (URL)</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="my-post-slug"
              className="w-full border border-[#e0e0d8] rounded-sm px-3 py-2 text-sm outline-none focus:border-black transition-colors font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 mb-1.5">SEO Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description for search results and social sharing"
            className="w-full border border-[#e0e0d8] rounded-sm px-3 py-2 text-sm outline-none focus:border-black transition-colors"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500">Content (Markdown)</label>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setPreview(!preview)}
                className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-400 hover:text-black transition-colors cursor-pointer"
              >
                {preview ? "Edit" : "Preview"}
              </button>
              <label className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-400 hover:text-black transition-colors cursor-pointer">
                {uploading ? "Uploading..." : "Upload Image"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
          </div>
          {preview ? (
            <div className="min-h-[300px] border border-[#e0e0d8] rounded-sm p-4 markdown-body text-sm" dangerouslySetInnerHTML={{ __html: previewHtml }} />
          ) : (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post in Markdown..."
              rows={16}
              className="w-full border border-[#e0e0d8] rounded-sm px-3 py-2 text-sm outline-none focus:border-black transition-colors font-mono resize-y"
            />
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft}
              onChange={(e) => setDraft(e.target.checked)}
              className="h-4 w-4 rounded-sm border-gray-300 text-black focus:ring-black"
            />
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500">Save as Draft</span>
          </label>

          <div className="flex items-center gap-3">
            {message && <span className="text-[10px] font-mono text-gray-500">{message}</span>}
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-black text-white text-[10px] font-mono font-bold tracking-wider uppercase rounded-sm hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {saving ? "Saving..." : draft ? "Save Draft" : "Publish"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
