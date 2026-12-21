import axios from "axios";
import type { Response } from "express";
import type { AuthRequest } from "../middlewares/authMiddleware.js";
import { Account, type IAccount } from "../models/Accounts.js";
import { User } from "../models/User.js";
import { imageUrl, options } from "../utils/publisherMedia.js";

type Destination = "facebook" | "instagram";
const base = "https://zernio.com/api/v1";

function auth() {
  const key = process.env.ZERNIO_API_KEY;
  if (!key) throw new Error("Configure ZERNIO_API_KEY on the server");
  return { ...options, headers: { Authorization: "Bearer " + key } };
}

async function profileFor(user: AuthRequest["user"]) {
  if (user.zernioProfileId) return user.zernioProfileId;
  const { data } = await axios.post(base + "/profiles", { name: user._id.toString() }, auth());
  const profile = data.profile ?? data;
  const id = profile._id || profile.id;
  if (typeof id !== "string" || !id) throw new Error("Missing profile ID");
  const saved = await User.findOneAndUpdate(
    { _id: user._id, zernioProfileId: null },
    { $set: { zernioProfileId: id } },
    { returnDocument: "after" },
  );
  const profileId = saved?.zernioProfileId || (await User.findById(user._id))?.zernioProfileId;
  if (!profileId) throw new Error("Missing saved profile");
  return profileId;
}

export const connectZernio = (platform: Destination) => async (req: AuthRequest, res: Response) => {
  if (!process.env.ZERNIO_API_KEY || !process.env.FRONTEND_URL) {
    res.status(503).json({ message: "Configure ZERNIO_API_KEY and FRONTEND_URL on the server" });
    return;
  }
  try {
    const profileId = await profileFor(req.user);
    const redirect = new URL("/accounts", process.env.FRONTEND_URL);
    redirect.searchParams.set("zernio", platform);
    const { data } = await axios.get(base + "/connect/" + platform, {
      ...auth(), params: { profileId, redirect_url: redirect.href },
    });
    const url = new URL(data.authUrl);
    if (url.protocol !== "https:") throw new Error("Invalid authorization URL");
    res.set("Cache-Control", "no-store").json({ url: url.href });
  } catch {
    res.status(502).json({ message: "Could not start Zernio login. Check your API key and profile limit." });
  }
};

export const syncZernio = (platform: Destination) => async (req: AuthRequest, res: Response) => {
  const profileId = req.user.zernioProfileId;
  if (!profileId) {
    res.status(400).json({ message: "Start the connection again." });
    return;
  }
  try {
    const { data } = await axios.get(base + "/accounts", { ...auth(), params: { profileId } });
    const matches = (data.accounts ?? data).filter((a: any) =>
      a.platform === platform && a.isActive !== false &&
      (a.profileId?._id ?? a.profileId ?? profileId) === profileId &&
      (!req.body?.accountId || (a._id || a.id) === req.body.accountId));
    const account = matches[0];
    const id = account?._id || account?.id;
    if (matches.length !== 1 || typeof id !== "string" || !id) {
      res.status(409).json({ message: "Connect exactly one active " + platform + " account in this Zernio profile." });
      return;
    }
    await Account.findOneAndUpdate(
      { user: req.user._id, platform, zernioAccountId: { $type: "string" } },
      { $set: { user: req.user._id, platform, zernioAccountId: id, providerAccountId: id,
        handle: account.username || account.displayName || id, avatarUrl: account.profilePicture || "",
        status: "connected", lastSyncedAt: new Date() } },
      { upsert: true, runValidators: true },
    );
    res.json({ platform });
  } catch {
    res.status(502).json({ message: "Unable to sync the connected account from Zernio." });
  }
};

export async function disconnectZernio(id: string) {
  await axios.delete(base + "/accounts/" + encodeURIComponent(id), {
    ...auth(), validateStatus: status => status === 404 || (status >= 200 && status < 300),
  });
}

export async function publishZernio(account: IAccount, post: { content?: string | null; mediaUrl?: string | null }) {
  const { platform, zernioAccountId } = account;
  if (!zernioAccountId || (platform !== "facebook" && platform !== "instagram")) {
    throw new Error("Reconnect through Zernio");
  }
  const instagram = platform === "instagram";
  if (instagram && !post.mediaUrl) throw new Error("Instagram requires an image");
  const { data } = await axios.post(base + "/posts", {
    content: post.content || "",
    publishNow: true,
    platforms: [{ platform, accountId: zernioAccountId }],
    ...(post.mediaUrl ? { mediaItems: [{ type: "image",
      url: imageUrl(post.mediaUrl, instagram ? "c_pad,w_1080,h_1350,b_black,f_jpg" : "") }] } : {}),
  }, { ...auth(), timeout: 90000 });
  const result = data?.post ?? data;
  if (!(result?._id || result?.id) || ["failed", "partial", "draft"].includes(result.status) ||
      result.platforms?.some((p: any) => p.status === "failed")) {
    throw new Error("Zernio did not accept the " + platform + " post");
  }
}
