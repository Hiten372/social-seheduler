import type { Types } from "mongoose";
import type { Platform } from "../models/Accounts.js";
import crypto from "node:crypto";
import axios from "axios";
import type { Response, Request } from "express";
import type { AuthRequest } from "../middlewares/authMiddleware.js";
import { OAuthState } from "../models/OAuthState.js";
import { Account } from "../models/Accounts.js";
import { decryptToken } from "../utils/encryption.js";
import { xTokens } from "../services/oauth/twitterOAuth.js";

const random = () => crypto.randomBytes(32).toString("base64url");
const expiry = () => new Date(Date.now() + 600000);
const platform = "twitter";
export async function connect(req: AuthRequest, res: Response) {
  const { X_CLIENT_ID: id, X_CLIENT_SECRET: secret, X_REDIRECT_URI: redirect } = process.env;
  if (!id || !secret || !redirect || !process.env.FRONTEND_URL) {
    res.status(503).json({ message: "Configure X credentials and callback URL on the server" });
    return;
  }
  const state = random();
  const verifier = random();
  await OAuthState.create({ user: req.user._id, platform, state, verifier, expiresAt: expiry() });
  const params = new URLSearchParams({ client_id: id, redirect_uri: redirect, state, response_type: "code" });
  params.set("code_challenge", crypto.createHash("sha256").update(verifier).digest("base64url"));
  params.set("code_challenge_method", "S256");
  params.set("scope", "tweet.read tweet.write users.read media offline.access");
  const endpoint = "https://x.com/i/oauth2/authorize";
  res.set("Cache-Control", "no-store").json({ url: endpoint + "?" + params });
}

type Choice = { providerAccountId: string; handle: string; accessToken: string; refreshToken?: string; tokenExpiresAt?: Date };
async function save(user: Types.ObjectId, platform: string, choice: Choice) {
  if (!choice.providerAccountId || !choice.handle || !choice.accessToken) throw new Error("Invalid identity");
  await Account.findOneAndUpdate({ user, platform: platform as Platform, providerAccountId: choice.providerAccountId },
    { $set: { ...choice, status: "connected" } }, { upsert: true, runValidators: true });
}

export async function callback(req: Request, res: Response) {
  const redirect = process.env.X_REDIRECT_URI;
  const front = new URL("/accounts", process.env.FRONTEND_URL).href;
  const { state, code } = req.query;
  if (typeof state !== "string") { res.status(400).send("Invalid state"); return; }
  const session = await OAuthState.findOneAndDelete({ state, platform, expiresAt: { $gt: new Date() } });
  if (!session) { res.status(400).send("Expired OAuth request"); return; }
  try {
    if (typeof code !== "string" || req.query.error || !redirect) throw new Error("Authorization failed");
    const tokens = await xTokens({ grant_type: "authorization_code", code, redirect_uri: redirect,
      code_verifier: session.verifier! });
    const { data } = await axios.get("https://api.x.com/2/users/me", {
      headers: { Authorization: "Bearer " + decryptToken(tokens.accessToken) }, timeout: 15000, maxRedirects: 0,
    });
    await save(session.user, platform, { ...tokens, providerAccountId: data.data.id, handle: data.data.username });
    res.redirect(front + "?connected=" + platform);
  } catch (error) {
    if (axios.isAxiosError(error)) console.error(platform, "OAuth HTTP", error.response?.status);
    res.redirect(front + "?error=connection_failed");
  }
}
