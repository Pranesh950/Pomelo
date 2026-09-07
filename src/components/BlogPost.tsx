import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar } from "lucide-react";
import { marked } from "marked";

interface BlogPostData {
  slug: string;
  title: string;
  description: string;
  publishedDate: string;
  featuredImage: string;
  draft: boolean;
  html: string;
}

export default function BlogPost() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState<BlogPostData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/blog/posts/${slug}`)
      .then((res) => {
        if (!res.ok) throw new Error("API unavailable");
        return res.json();
      })
      .then((data) => setPost(data))
      .catch(() =>
        fetch(`/blog/${slug}/data.json`)
          .then((res) => {
            if (!res.ok) throw new Error("Not found");
            return res.json();
          })
          .then((data) => setPost(data))
          .catch(() => setPost(null))
      )
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!post) return;
    // Remove dynamic meta tags from any previous blog post to avoid duplicates
    document.head.querySelectorAll('meta[name][content], meta[property][content]').forEach(el => el.remove());

    document.title = `${post.title} - StartupWiki Blog`;
    const setMeta = (attr: string, name: string, content: string) => {
      if (!content) return;
      const key = attr === "property" ? "property" : "name";
      // Remove any existing tag with the same key+name before adding
      const existing = document.head.querySelector(`meta[${key}="${name}"]`);
      if (existing) existing.remove();
      const el = document.createElement("meta");
      el.setAttribute(key, name);
      el.setAttribute("content", content);
      document.head.appendChild(el);
    };
    setMeta("name", "description", post.description);
    setMeta("property", "og:title", `${post.title} - StartupWiki Blog`);
    setMeta("property", "og:description", post.description);
    setMeta("property", "og:type", "article");
    setMeta("property", "og:url", window.location.href);
    const DEFAULT_IMAGE = window.location.origin + '/badges/featured-on-startupwiki.svg';
    setMeta("property", "og:image", post.featuredImage || DEFAULT_IMAGE);
    setMeta("name", "twitter:image", post.featuredImage || DEFAULT_IMAGE);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", `${post.title} - StartupWiki Blog`);
    setMeta("name", "twitter:description", post.description);
  }, [post]);

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-black"></div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="py-20 max-w-3xl mx-auto px-4 text-center">
        <h1 className="font-sans text-2xl font-black text-black mb-4">Post not found</h1>
        <button onClick={() => navigate("/blog")} className="text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 hover:text-black cursor-pointer">
          ← Back to Blog
        </button>
      </div>
    );
  }

  return (
    <div className="py-12 md:py-20 max-w-3xl mx-auto px-4">
      <button
        onClick={() => navigate("/blog")}
        className="mb-8 flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-wider uppercase text-gray-500 hover:text-black transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3 w-3" /> Back to Blog
      </button>

      <article>
        <div className="flex items-center gap-2 text-[10px] font-mono text-gray-400 mb-4">
          <Calendar className="h-3 w-3" />
          <span>{new Date(post.publishedDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
        </div>

        <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-4">{post.title}</h1>

        {post.featuredImage && (
          <img src={post.featuredImage} alt={post.title} className="w-full rounded-sm border border-[#e0e0d8] mb-8 max-h-96 object-cover" />
        )}

        <div
          className="markdown-body text-sm leading-relaxed text-gray-700"
          dangerouslySetInnerHTML={{ __html: post.html }}
        />
      </article>
    </div>
  );
}
