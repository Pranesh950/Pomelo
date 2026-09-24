import { handleDeleteLaunch, handleGetLaunch, handleListLaunches, handleSearchLaunches, handleSubmitLaunch } from "./lib/launch.js";

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    // The board fetches the whole list; the archive search below the board
    // asks by query; a launch page asks for one by id.
    if (typeof req.query?.q === "string" && req.query.q.trim()) {
      return handleSearchLaunches(req, res);
    }
    if (typeof req.query?.id === "string" && req.query.id.trim()) {
      return handleGetLaunch(req, res);
    }
    return handleListLaunches(req, res);
  }
  if (req.method === "POST") {
    return handleSubmitLaunch(req, res);
  }
  // Admin-only (checked inside): removes a launch from the board.
  if (req.method === "DELETE") {
    return handleDeleteLaunch(req, res);
  }
  return res.status(405).json({ error: "Method not allowed" });
}
