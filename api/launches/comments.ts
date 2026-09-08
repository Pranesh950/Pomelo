import { db } from "../../server.js";

const COMMENTS_COLLECTION = "launch_comments";

export default async function handler(req: any, res: any) {
  const { launchId } = req.query;
  if (!launchId) {
    return res.status(400).json({ error: "launchId is required" });
  }

  if (req.method === "GET") {
    try {
      const snapshot = await db
        .collection(COMMENTS_COLLECTION)
        .where("launchId", "==", launchId)
        .orderBy("createdAt", "desc")
        .limit(50)
        .get();

      const comments = snapshot.docs.map((doc: any) => ({
        id: doc.id,
        ...doc.data(),
      }));

      return res.json(comments);
    } catch (err: any) {
      console.error("Failed to fetch comments:", err);
      return res.status(500).json({ error: "Failed to fetch comments" });
    }
  }

  if (req.method === "POST") {
    try {
      const { authorName, authorEmail, content } = req.body || {};
      if (!authorName?.trim() || !content?.trim()) {
        return res.status(400).json({ error: "authorName and content are required" });
      }

      const comment = {
        launchId,
        authorName: authorName.trim().slice(0, 60),
        authorEmail: authorEmail?.trim().slice(0, 120) || "",
        content: content.trim().slice(0, 1000),
        createdAt: new Date().toISOString(),
      };

      const docRef = await db.collection(COMMENTS_COLLECTION).add(comment);

      return res.status(201).json({ id: docRef.id, ...comment });
    } catch (err: any) {
      console.error("Failed to create comment:", err);
      return res.status(500).json({ error: "Failed to create comment" });
    }
  }

  if (req.method === "DELETE") {
    try {
      const { commentId } = req.query || {};
      if (!commentId) {
        return res.status(400).json({ error: "commentId is required" });
      }

      await db.collection(COMMENTS_COLLECTION).doc(commentId).delete();
      return res.status(204).end();
    } catch (err: any) {
      console.error("Failed to delete comment:", err);
      return res.status(500).json({ error: "Failed to delete comment" });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}
