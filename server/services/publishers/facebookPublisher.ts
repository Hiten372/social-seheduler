import axios from "axios";
import type { IAccount } from "../../models/Accounts.js";
import { imageUrl, options } from "../../utils/publisherMedia.js";
import { graph } from "../oauth/facebookOAuth.js";
import { decryptToken } from "../../utils/encryption.js";

export async function publishFacebook(
  account: IAccount,
  post: { content?: string | null; mediaUrl?: string | null },
) {
  const text = post.content || "";
  const image = post.mediaUrl ? imageUrl(post.mediaUrl) : undefined;
  const auth = {
    ...options,
    headers: { Authorization: "Bearer " + decryptToken(account.accessToken!) },
  };
  const endpoint =
    graph() + "/" + encodeURIComponent(account.providerAccountId);
  const result = await axios.post(
    endpoint + (image ? "/photos" : "/feed"),
    new URLSearchParams(
      image ? { url: image, caption: text } : { message: text },
    ),
    auth,
  );
  if (!result.data.id)
    throw new Error("Facebook did not confirm publication");
}
