// Firestore access goes through the shared helper in api/lib/launch.ts —
// importing `db` from server.js had no matching export (build break) and would
// have pulled the whole Express bundle into this function.
import { getFirestoreDb } from "../lib/launch.js";

const COMMENTS_COLLECTION = "launch_comments";

export default async function handler(req: any, res: any) {
  // POST sends the launch id in the JSON body while GET/DELETE put it on the
  // query string, so accept it from either place. Only reading req.query here
  // made every comment POST fail with "launchId is required".
  const launchId = req.query?.launchId || req.body?.launchId;
  if (!launchId) {
    return res.status(400).json({ error: "launchId is required" });
  }

  const db = await getFirestoreDb();
  if (!db) {
    return res.status(503).json({ error: "Comments are not available right now." });
  }

  if (req.method === "GET") {
    try {
      // Sorted in memory instead of .orderBy("createdAt"): a where filter plus
      // an orderBy on a different field needs a composite index in Firestore,
      // which this project does not have (the query failed with
      // FAILED_PRECONDITION). Comment volume per launch is small, so a
      // single-field query plus a client-side sort is fine.
      const snapshot = await db
        .collection(COMMENTS_COLLECTION)
        .where("launchId", "==", launchId)
        .get();

      const comments = snapshot.docs
        .map((doc: any) => ({ id: doc.id, ...doc.data() }))
        .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 50);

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
