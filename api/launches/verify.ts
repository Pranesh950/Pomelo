import { handleVerifyLaunch } from "../_lib/launch";

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ verified: false, message: "Method not allowed" });
  }
  await handleVerifyLaunch(req, res);
}