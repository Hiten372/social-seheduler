import axios from "axios";
import type { IAccount } from "../../models/Accounts.js";
import { imageUrl, options } from "../../utils/publisherMedia.js";
import { xAccess } from "../oauth/twitterOAuth.js";

export async function publishTwitter(
  account: IAccount,
  post: { content?: string | null; mediaUrl?: string | null },
) {
  const text = post.content || "";
  const image = post.mediaUrl ? imageUrl(post.mediaUrl) : undefined;
  const token = await xAccess(account);
  const auth = { ...options, headers: { Authorization: "Bearer " + token } };
  let media;
  if (image) {
    const file = await axios.get(image, {
      ...options,
      responseType: "arraybuffer",
      maxContentLength: 5 * 1024 * 1024,
    });
    const uploaded = await axios.post(
      "https://api.x.com/2/media/upload",
      {
        media: Buffer.from(file.data).toString("base64"),
        media_category: "tweet_image",
      },
      auth,
    );
    if (!uploaded.data.data?.id) throw new Error("X image upload failed");
    media = { media_ids: [uploaded.data.data.id] };
  }
  const result = await axios.post(
    "https://api.x.com/2/tweets",
    { text, media },
    auth,
  );
  if (!result.data.data?.id) throw new Error("X did not confirm publication");
}
