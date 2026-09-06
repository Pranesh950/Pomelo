import { handleAutofillLaunch } from "../lib/launch.js";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  await handleAutofillLaunch(req, res);
}