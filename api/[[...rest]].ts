// Import the Express app from source (not dist/server.cjs) so this function
// builds on Vercel the same way api/sitemap.ts does — without depending on a
// gitignored build artifact that dashboard-configured builds may never produce.
import app from "../server";

export default function handler(req: any, res: any) {
  app(req, res);
}
