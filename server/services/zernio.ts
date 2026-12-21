import axios, { type AxiosResponse } from "axios";
import { setTimeout as wait } from "node:timers/promises";
import type { Response } from "express";
import type { AuthRequest } from "../middlewares/authMiddleware.js";
import { Account, type IAccount } from "../models/Accounts.js";
import { User } from "../models/User.js";
import { imageUrl, options } from "../utils/publisherMedia.js";

const platform = "instagram";
const base = "https://api.zernio.com/v2";

function auth(operation?: string) {
  const key = process.env.ZERNIO_API_KEY;
  if (!key) throw new Error("Configure ZERNIO_API_KEY on the server");
  return { ...options, headers: { Authorization: "Bearer " + key,
    ...(operation ? { "Idempotency-Key": operation } : {}) } };
}

function providerError(error: unknown) {
  if (!axios.isAxiosError(error)) return;
  const response = error.response;
  const detail = response?.data?.error;
  const rateLimited = response?.status === 429 || detail?.code === "rate_limited";
  return {
    code: detail?.code || "provider_unavailable",
    requestId: detail?.requestId,
    retryable: detail?.retryable ?? (rateLimited || !response),
    retryAfter: response?.headers?.["retry-after"],
    scope: detail?.details?.scope,
    rateLimited,
  };
}

export function respondZernioError(res: Response, error: unknown, message: string) {
  const info = providerError(error);
  if (info?.retryAfter) res.set("Retry-After", String(info.retryAfter));
  if (info?.rateLimited) message = "Instagram rate limit reached. Try again later.";
  res.status(info?.rateLimited ? 429 : 502).json({ message, ...info });
}

async function finishJob(response: AxiosResponse, fallbackId?: string) {
  const location = response.headers?.location;
  const path = location ? new URL(location, base).pathname : "";
  const id = path.match(/^\/v2\/jobs\/([a-zA-Z0-9_-]+)$/)?.[1] || fallbackId;
  if (!id) throw new Error("Zernio returned no job ID");
  for (let attempt = 0; attempt < 30; attempt++) {
    if (attempt) await wait(2000);
    const { data }: AxiosResponse<{ id: string; status: string; errors?: unknown[] }> = await axios.get(base + "/jobs/" + encodeURIComponent(id), auth());
    if (data.id !== id) throw new Error("Unexpected Zernio job");
    if (data.status === "failed" || data.errors?.length) throw new Error("Zernio job failed: " + id);
    if (data.status === "succeeded") return;
    if (!["queued", "running"].includes(data.status)) throw new Error("Unknown Zernio job status");
  }
  throw new Error("Zernio job still pending. Verify delivery before retrying: " + id);
}

async function profileFor(user: AuthRequest["user"]) {
  if (user.zernioProfileId) return user.zernioProfileId;
  const { data } = await axios.post(base + "/profiles", { name: user._id.toString() }, auth("profile-" + user._id));
  const id = data.id;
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

export const connectZernio = async (req: AuthRequest, res: Response) => {
  if (!process.env.ZERNIO_API_KEY || !process.env.FRONTEND_URL) {
    res.status(503).json({ message: "Configure ZERNIO_API_KEY and FRONTEND_URL on the server" });
    return;
  }
  try {
    const profileId = await profileFor(req.user);
    const redirect = new URL("/accounts", process.env.FRONTEND_URL);
    redirect.searchParams.set("zernio", platform);
    const { data } = await axios.post(base + "/connections", {
      platform, profileId, redirectUrl: redirect.href,
    }, auth());
    const url = new URL(data.authUrl);
    if (url.protocol !== "https:") throw new Error("Invalid authorization URL");
    res.set("Cache-Control", "no-store").json({ url: url.href });
  } catch (error) {
    respondZernioError(res, error, "Could not start Instagram login.");
  }
};

export const syncZernio = async (req: AuthRequest, res: Response) => {
  const profileId = req.user.zernioProfileId;
  if (!profileId) {
    res.status(400).json({ message: "Start the connection again." });
    return;
  }
  try {
    const connectionId = req.body?.connectionId;
    if (typeof connectionId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(connectionId)) {
      res.status(400).json({ message: "Missing Instagram connection. Connect again." });
      return;
    }
    const { data: connection } = await axios.get(base + "/connections/" + connectionId, auth());
    if (connection.id !== connectionId || connection.profileId !== profileId ||
        connection.platform !== platform || connection.status !== "connected" ||
        !Array.isArray(connection.accountIds) || !connection.accountIds.length) {
      res.status(409).json({ message: "Instagram login did not complete for this profile." });
      return;
    }
    type RemoteAccount = { id: string; platform: string; profileId: string; status: string;
      isActive: boolean; needsReconnection: boolean; username: string; displayName?: string; profilePicture?: string };
    const matches: RemoteAccount[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const page: AxiosResponse<{ data: RemoteAccount[]; pagination: { hasMore: boolean; nextCursor?: string } }> =
        await axios.get(base + "/accounts", { ...auth(), params: { profileId, limit: 100, cursor } });
      const { data, pagination } = page.data;
      matches.push(...data.filter(a => a.platform === platform && a.profileId === profileId &&
        a.status === "connected" && a.isActive !== false && !a.needsReconnection &&
        connection.accountIds.includes(a.id) && (!req.body.accountId || a.id === req.body.accountId)));
      if (!pagination.hasMore) break;
      cursor = pagination.nextCursor;
      if (!cursor || seen.has(cursor)) throw new Error("Invalid Zernio cursor");
      seen.add(cursor);
    } while (cursor);
    const account = matches[0];
    const id = account?.id;
    if (matches.length !== 1 || !id) {
      res.status(409).json({ message: "Connect exactly one active Instagram account." });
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
  } catch (error) {
    respondZernioError(res, error, "Unable to sync Instagram.");
  }
};

export async function disconnectZernio(id: string, linkId: string) {
  const response = await axios.delete(base + "/accounts/" + encodeURIComponent(id), {
    ...auth("disconnect-" + linkId + "-" + id),
    validateStatus: status => status === 404 || status === 202,
  });
  if (response.status === 202) await finishJob(response, response.data?.id);
}

export async function publishZernio(account: IAccount, post: { _id: unknown; content?: string | null; mediaUrl?: string | null }) {
  const { platform, zernioAccountId } = account;
  if (!zernioAccountId || platform !== "instagram") {
    throw new Error("Reconnect through Zernio");
  }
  if (!post.mediaUrl) throw new Error("Instagram requires an image");
  if (!post._id) throw new Error("Missing scheduled post ID");
  try {
    const response = await axios.post(base + "/posts", {
      content: post.content || "",
      publishNow: true,
      platforms: [{ platform, accountId: zernioAccountId }],
      mediaItems: [{ type: "image", url: imageUrl(post.mediaUrl, "c_pad,w_1080,h_1350,b_black,f_jpg") }],
    }, { ...auth("instagram-" + post._id), timeout: 90000 });
    if (response.status === 202) return await finishJob(response);
    if (!response.data?.id || response.data.status !== "published") throw new Error("Zernio did not accept the Instagram post");
  } catch (error) {
    const info = providerError(error);
    if (!info) throw error;
    throw new Error("Zernio " + info.code + (info.requestId ? " request " + info.requestId : "") +
      (info.retryAfter ? " retry after " + info.retryAfter + " seconds" : ""));
  }
}
