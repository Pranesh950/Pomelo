import { useState, useEffect } from "react";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { LaunchComment } from "../types";

interface CommentSectionProps {
  launchId: string;
  isLoggedIn: boolean;
  userEmail?: string;
}

export default function CommentSection({ launchId, isLoggedIn, userEmail }: CommentSectionProps) {
  const [comments, setComments] = useState<LaunchComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [authorName, setAuthorName] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!expanded) return;
    setLoading(true);
    fetch(`/api/launches/comments?launchId=${encodeURIComponent(launchId)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setComments(Array.isArray(data) ? data : []))
      .catch(() => setComments([]))
      .finally(() => setLoading(false));
  }, [expanded, launchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !content.trim() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/launches/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ launchId, authorName: authorName.trim(), authorEmail: userEmail || "", content: content.trim() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to post comment");
      }
      const newComment = await res.json();
      setComments((prev) => [newComment, ...prev]);
      setContent("");
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!confirm("Delete this comment?")) return;
    try {
      await fetch(`/api/launches/comments?launchId=${encodeURIComponent(launchId)}&commentId=${commentId}`, { method: "DELETE" });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {}
  };

  // Spacing belongs to the card that hosts the section: LaunchCard places the
  // toggle inside its own footer row, so no top margin is baked in here.
  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 hover:text-black transition-colors cursor-pointer"
      >
        <MessageCircle className="h-3 w-3" />
        {comments.length > 0 ? `${comments.length} comment${comments.length === 1 ? "" : "s"}` : "Comment"}
      </button>

      {expanded && (
        <div className="mt-3 border-t border-gray-100 pt-3 space-y-3">
          {/* Comment form */}
          <form onSubmit={handleSubmit} className="space-y-2">
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Your name"
              maxLength={60}
              className="w-full rounded-sm border-2 border-gray-200 bg-white px-3 py-1.5 text-[11px] font-mono focus:outline-none focus:border-black transition-colors"
            />
            <div className="flex gap-2">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Add a comment..."
                maxLength={1000}
                rows={2}
                className="flex-1 rounded-sm border-2 border-gray-200 bg-white px-3 py-1.5 text-[11px] font-mono resize-none focus:outline-none focus:border-black transition-colors"
              />
              <button
                type="submit"
                disabled={!authorName.trim() || !content.trim() || submitting}
                className="self-end rounded-sm border-2 border-black bg-black px-3 py-1.5 text-white shadow-[2px_2px_0_#000] hover:shadow-[3px_3px_0_#000] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer disabled:bg-gray-300 disabled:border-gray-300 disabled:shadow-none disabled:cursor-not-allowed"
              >
                <Send className="h-3 w-3" />
              </button>
            </div>
            {error && <p className="text-[10px] font-mono text-red-600">{error}</p>}
          </form>

          {/* Comments list */}
          {loading ? (
            <p className="text-[10px] font-mono text-gray-400">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="text-[10px] font-mono text-gray-300">No comments yet. Be the first!</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {comments.map((comment) => (
                <div key={comment.id} className="rounded-sm border-2 border-gray-100 bg-[#fafafa] p-2.5 group">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-gray-700">{comment.authorName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono text-gray-300">
                        {new Date(comment.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                      {isLoggedIn && comment.authorEmail === userEmail && (
                        <button
                          type="button"
                          onClick={() => handleDelete(comment.id)}
                          className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all cursor-pointer"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-gray-600 leading-relaxed whitespace-pre-wrap">{comment.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
