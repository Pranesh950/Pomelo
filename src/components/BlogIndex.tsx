import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, ArrowRight, Rocket } from "lucide-react";

interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  publishedDate: string;
  featuredImage: string;
  draft: boolean;
}

interface LaunchRecord {
  id: string;
  name: string;
  tagline: string;
  about: string;
  logoUrl: string;
  gallery: string[];
  websiteUrl: string;
  launchDate: string;
  launchUntil: string;
  votes: number;
  verifiedAt: string;
}

export default function BlogIndex() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogPostMeta[]>([]);
  const [launches, setLaunches] = useState<LaunchRecord[]>([]);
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
    fetch("/api/launches")
      .then((res) => res.ok ? res.json() : Promise.reject())
      .then((data) => { if (Array.isArray(data)) setLaunches(data); })
      .catch(() => {});
  }, []);

  const activeLaunches = launches
    .filter(l => l.verifiedAt && new Date(l.launchUntil).getTime() > Date.now())
    .sort((a, b) => (b.votes || 0) - (a.votes || 0))
    .slice(0, 3);

  return (
    <div className="py-12 md:py-20 max-w-4xl mx-auto px-4">
      <h1 className="font-sans text-3xl font-black tracking-tight text-black mb-2">Blog</h1>
      <p className="text-sm text-gray-500 font-mono mb-10">Insights, deep dives, and updates from the StartupWiki team.</p>

      {activeLaunches.length > 0 && (
        <div className="mb-10 p-4 border-2 border-black bg-white rounded-sm shadow-[3px_3px_0_#111]">
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-500 mb-3">
            <Rocket className="h-3 w-3" />
            <span>Featured on the launch board</span>
          </div>
          <p className="text-xs text-gray-500 mb-3">New products from independent makers — verified and upvoted by the StartupWiki community.</p>
          <div className="space-y-2">
            {activeLaunches.map(launch => (
              <a
                key={launch.id}
                href={launch.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-3 border border-[#e0e0d8] rounded-sm p-3 hover:border-black transition-all"
              >
                <div className="shrink-0 w-10 h-10 rounded-sm bg-[#f6f6ef] border-2 border-black flex items-center justify-center overflow-hidden">
                  {launch.gallery[0] ? (
                    <img src={launch.gallery[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-lg">🚀</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-sans text-sm font-bold text-black group-hover:underline">{launch.name}</p>
                  <p className="text-xs text-gray-500 line-clamp-1">{launch.tagline || launch.about}</p>
                </div>
              </a>
            ))}
          </div>
          <div className="mt-3 text-center">
            <a
              href="/launch"
              className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-black hover:underline"
            >
              See all active launches <ArrowRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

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
