import axios from "axios";
import type { IAccount } from "../../models/Accounts.js";
import { imageUrl, options } from "../../utils/publisherMedia.js";
import { graph } from "../oauth/facebookOAuth.js";
import { decryptToken } from "../../utils/encryption.js";
import { setTimeout as delay } from "node:timers/promises";

export async function publishInstagram(
  account: IAccount,
  post: { content?: string | null; mediaUrl?: string | null },
) {
  const text = post.content || "";
  if (!post.mediaUrl) throw new Error("Instagram requires an image");
  const image = imageUrl(post.mediaUrl, "c_pad,w_1080,h_1350,b_black,f_jpg");
  const auth = {
    ...options,
    headers: { Authorization: "Bearer " + decryptToken(account.accessToken!) },
  };
  const endpoint =
    graph() + "/" + encodeURIComponent(account.providerAccountId);
  const container = await axios.post(
    endpoint + "/media",
    new URLSearchParams({ image_url: image, caption: text }),
    auth,
  );
  const id = container.data.id;
  if (!id) throw new Error("Instagram container creation failed");
  for (let attempt = 0; attempt < 12; attempt++) {
    const { data } = await axios.get(graph() + "/" + encodeURIComponent(id), {
      ...auth,
      params: { fields: "status_code" },
    });
    if (data.status_code === "FINISHED") {
      const result = await axios.post(
        endpoint + "/media_publish",
        new URLSearchParams({ creation_id: id }),
        auth,
      );
      if (!result.data.id)
        throw new Error("Instagram did not confirm publication");
      return;
    }
    if (data.status_code !== "IN_PROGRESS")
      throw new Error("Instagram rejected the image");
    await delay(5000);
  }
  throw new Error("Instagram image processing timed out");
}
