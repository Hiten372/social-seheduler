import axios from "axios";
import type { IAccount } from "../../models/Accounts.js";
import { decryptToken } from "../../utils/encryption.js";

export async function publishLinkedIn(
  account: IAccount,
  post: { content?: string | null; mediaUrl?: string | null; mediaType?: string | null },
) {
  if (!account.accessToken || !account.providerAccountId ||
      !account.tokenExpiresAt || account.tokenExpiresAt.getTime() <= Date.now()) {
    throw new Error("Reconnect LinkedIn before publishing");
  }
  const author = "urn:li:person:" + account.providerAccountId;
  const headers = {
    Authorization: "Bearer " + decryptToken(account.accessToken),
    "X-Restli-Protocol-Version": "2.0.0",
  };
  const options = { headers, timeout: 15000, maxRedirects: 0 };
  let asset: string | undefined;
  if (post.mediaUrl) {
    if (post.mediaType === "video") throw new Error("LinkedIn video is unsupported");
    const url = new URL(post.mediaUrl);
    const cloud = process.env.CLOUDINARY_CLOUD_NAME;
    if (!cloud || url.origin !== "https://res.cloudinary.com" ||
        !url.pathname.startsWith("/" + cloud + "/image/upload/")) {
      throw new Error("Use an uploaded Cloudinary image for LinkedIn");
    }
    const image = await axios.get(url.href, {
      responseType: "arraybuffer", timeout: 15000, maxRedirects: 0,
      maxContentLength: 10 * 1024 * 1024,
    });
    const registration = await axios.post(
      "https://api.linkedin.com/v2/assets?action=registerUpload",
      { registerUploadRequest: {
        owner: author, recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
        serviceRelationships: [{ relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" }],
      } }, options,
    );
    const value = registration.data.value;
    const upload = new URL(value.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"].uploadUrl);
    if (upload.protocol !== "https:" || !upload.hostname.endsWith(".linkedin.com") || !value.asset) {
      throw new Error("Invalid LinkedIn upload response");
    }
    await axios.put(upload.href, image.data, {
      ...options, headers: { ...headers, "Content-Type": "application/octet-stream" },
    });
    asset = value.asset;
  }
  const result = await axios.post("https://api.linkedin.com/v2/ugcPosts", {
    author, lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": {
        shareCommentary: { text: post.content || "" },
        shareMediaCategory: asset ? "IMAGE" : "NONE",
        ...(asset && { media: [{ status: "READY", media: asset }] }),
      },
    },
    visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
  }, options);
  if (result.status !== 201) throw new Error("LinkedIn did not confirm publication");
}
