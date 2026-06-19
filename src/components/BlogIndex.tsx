import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, ArrowRight } from "lucide-react";

interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  publishedDate: string;
  featuredImage: string;
  draft: boolean;
}

export default function BlogIndex() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogPostMeta[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/blog/posts")
      .then((res) => {
        if (!res.ok) throw new Error("API unavailable");
        return res.json();
      })
      .then((data) => {
        if (Array.isArray(data)) setPosts(data);
      })
      .catch(() =>
        fetch("/blog-posts.json")
          .then((res) => res.json())
          .then((data) => {
            if (Array.isArray(data)) setPosts(data);
          })
          .catch(() => {})
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="py-12 md:py-20 max-w-4xl mx-auto px-4">
      <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-2">Blog</h1>
      <p className="text-sm text-gray-500 font-mono mb-10">Insights, deep dives, and updates from the StartupWiki team.</p>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-black"></div>
        </div>
      ) : posts.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-gray-400 font-mono text-sm">No posts yet.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {posts.map((post) => (
            <article
              key={post.slug}
              onClick={() => navigate(`/blog/${post.slug}`)}
              className="group cursor-pointer bg-white border border-[#e0e0d8] rounded-sm p-6 hover:border-black transition-all"
            >
              <div className="flex items-start gap-2 text-[10px] font-mono text-gray-400 mb-3">
                <Calendar className="h-3 w-3" />
                <span>{new Date(post.publishedDate).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
              </div>
              <h2 className="font-sans text-lg font-bold text-black group-hover:underline mb-2">{post.title}</h2>
              <p className="text-sm text-gray-600 leading-relaxed mb-4">{post.description}</p>
              <div className="flex items-center gap-1 text-[10px] font-mono font-bold tracking-wider text-black group-hover:gap-2 transition-all">
                Read More <ArrowRight className="h-3 w-3" />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
