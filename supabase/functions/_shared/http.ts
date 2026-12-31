import { createClient } from "npm:@supabase/supabase-js@2";
import { network } from "./core.ts";
export const SITE = Deno.env.get("TMK_SITE") ?? "https://tmk.paceapp.fr";
export const cors = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
export const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
export async function person(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data } = token ? await db.auth.getUser(token) : { data: { user: null } };
  return data.user;
}
/** Empreintes à sens unique : la connexion seule, puis la connexion avec le type de navigateur. L'adresse n'est jamais enregistrée. */
export async function ipHash(req: Request, withBrowser = false): Promise<string> {
  // Dernière adresse ajoutée par le proxy de Supabase : le début de la liste peut être inventé par le visiteur.
  const ip = network((req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop() ?? "?").trim());
  const seen = withBrowser ? `${ip}|${(req.headers.get("user-agent") ?? "").slice(0, 300)}` : ip;
  const bytes = new TextEncoder().encode(`${seen}|${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`);
  return (withBrowser ? "d" : "") + [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
