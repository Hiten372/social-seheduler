import type { Types } from "mongoose";
import type { Platform } from "../models/Accounts.js";
﻿import crypto from "node:crypto";
import axios from "axios";
import type { Response, Request } from "express";
import type { AuthRequest } from "../middlewares/authMiddleware.js";
import { OAuthState } from "../models/OAuthState.js";
import { Account } from "../models/Accounts.js";
import { decryptToken } from "../utils/encryption.js";
import { metaAccounts } from "../services/oauth/facebookOAuth.js";
import { xTokens } from "../services/oauth/twitterOAuth.js";

const random = () => crypto.randomBytes(32).toString("base64url");
const expiry = () => new Date(Date.now() + 600000);
function settings(platform: string) {
  const x = platform === "twitter";
  return {
    x, id: x ? process.env.X_CLIENT_ID : process.env.META_APP_ID,
    secret: x ? process.env.X_CLIENT_SECRET : process.env.META_APP_SECRET,
    redirect: process.env[(x ? "X" : platform.toUpperCase()) + "_REDIRECT_URI"],
  };
}

export async function connect(req: AuthRequest, res: Response) {
  const platform = String(req.params.platform);
  const { x, id, secret, redirect } = settings(platform);
  if (!id || !secret || !redirect || !process.env.FRONTEND_URL) {
    res.status(503).json({ message: "Configure " + (x ? "X" : "Meta") + " credentials and callback URL on the server" });
    return;
  }
  const state = random();
  const verifier = x ? random() : undefined;
  await OAuthState.create({ user: req.user._id, platform, state, verifier, expiresAt: expiry() });
  const params = new URLSearchParams({ client_id: id, redirect_uri: redirect, state, response_type: "code" });
  if (verifier) {
    params.set("code_challenge", crypto.createHash("sha256").update(verifier).digest("base64url"));
    params.set("code_challenge_method", "S256");
    params.set("scope", "tweet.read tweet.write users.read media offline.access");
  } else {
    params.set("scope", "pages_show_list,pages_read_engagement," +
      (platform === "facebook" ? "pages_manage_posts" : "instagram_basic,instagram_content_publish"));
  }
  const endpoint = x ? "https://x.com/i/oauth2/authorize"
    : "https://www.facebook.com/" + (process.env.META_GRAPH_VERSION || "v27.0") + "/dialog/oauth";
  res.set("Cache-Control", "no-store").json({ url: endpoint + "?" + params });
}

type Choice = { providerAccountId: string; handle: string; accessToken: string; refreshToken?: string; tokenExpiresAt?: Date };
async function save(user: Types.ObjectId, platform: string, choice: Choice) {
  if (!choice.providerAccountId || !choice.handle || !choice.accessToken) throw new Error("Invalid identity");
  await Account.findOneAndUpdate({ user, platform: platform as Platform, providerAccountId: choice.providerAccountId },
    { $set: { ...choice, status: "connected" } }, { upsert: true, runValidators: true });
}

export async function callback(req: Request, res: Response) {
  const platform = String(req.params.platform);
  const { x, redirect } = settings(platform);
  const front = new URL("/accounts", process.env.FRONTEND_URL).href;
  const { state, code } = req.query;
  if (typeof state !== "string") { res.status(400).send("Invalid state"); return; }
  const session = await OAuthState.findOneAndDelete({ state, platform, expiresAt: { $gt: new Date() } });
  if (!session) { res.status(400).send("Expired OAuth request"); return; }
  try {
    if (typeof code !== "string" || req.query.error || !redirect) throw new Error("Authorization failed");
    if (x) {
      const tokens = await xTokens({ grant_type: "authorization_code", code, redirect_uri: redirect,
        code_verifier: session.verifier! });
      const { data } = await axios.get("https://api.x.com/2/users/me", {
        headers: { Authorization: "Bearer " + decryptToken(tokens.accessToken) }, timeout: 15000, maxRedirects: 0,
      });
      await save(session.user, platform, { ...tokens, providerAccountId: data.data.id, handle: data.data.username });
    } else {
      const choices = await metaAccounts(code, redirect, platform === "instagram");
      if (!choices.length) { res.redirect(front + "?error=no_" + platform); return; }
      if (choices.length > 1) {
        const ticket = random();
        await OAuthState.create({ user: session.user, platform: "select_" + platform, state: ticket,
          choices, expiresAt: expiry() });
        res.redirect(front + "?choose=" + ticket);
        return;
      }
      await save(session.user, platform, choices[0]);
    }
    res.redirect(front + "?connected=" + platform);
  } catch (error) {
    if (axios.isAxiosError(error)) console.error(platform, "OAuth HTTP", error.response?.status);
    res.redirect(front + "?error=connection_failed");
  }
}

export async function choose(req: AuthRequest, res: Response) {
  const filter = { state: String(req.params.ticket), user: req.user._id,
    platform: { $in: ["select_instagram", "select_facebook"] }, expiresAt: { $gt: new Date() } };
  const session = req.method === "GET" ? await OAuthState.findOne(filter) : await OAuthState.findOneAndDelete(filter);
  if (!session) { res.status(400).json({ message: "Selection expired. Connect again." }); return; }
  const platform = session.platform.slice(7);
  if (req.method === "GET") {
    res.json({ platform, choices: session.choices.map(c => ({ id: c.providerAccountId, handle: c.handle })) });
    return;
  }
  const choice = session.choices.find(c => c.providerAccountId === req.body?.id);
  if (!choice) { res.sendStatus(400); return; }
  await save(session.user, platform, choice.toObject());
  res.json({ platform });
}
