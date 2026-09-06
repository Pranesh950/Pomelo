import { handleListLaunches, handleSubmitLaunch } from "./lib/launch.js";

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    return handleListLaunches(req, res);
  }
  if (req.method === "POST") {
    return handleSubmitLaunch(req, res);
  }
  return res.status(405).json({ error: "Method not allowed" });
}