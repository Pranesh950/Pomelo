import { handleGetLaunch, handleListLaunches, handleSubmitLaunch } from "./lib/launch.js";

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    // The board fetches the whole list; a launch page asks for one by id.
    if (typeof req.query?.id === "string" && req.query.id.trim()) {
      return handleGetLaunch(req, res);
    }
    return handleListLaunches(req, res);
  }
  if (req.method === "POST") {
    return handleSubmitLaunch(req, res);
  }
  return res.status(405).json({ error: "Method not allowed" });
}
