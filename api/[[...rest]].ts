import mod from "../dist/server.cjs";

const app = (mod as any).default || mod;

export default function handler(req: any, res: any) {
  app(req, res);
}
