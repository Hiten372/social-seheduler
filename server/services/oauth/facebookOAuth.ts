import axios from "axios";
import { encryptToken } from "../../utils/encryption.js";

export const graph = () => "https://graph.facebook.com/" + (process.env.META_GRAPH_VERSION || "v27.0");
export async function facebookPages(code: string, redirect_uri: string) {
  const app = { client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET! };
  const exchange = async (params: Record<string, string>) => {
    const { data } = await axios.get(graph() + "/oauth/access_token", {
      params: { ...app, ...params }, timeout: 15000, maxRedirects: 0,
    });
    if (!data.access_token) throw new Error("Missing Meta access token");
    return data.access_token as string;
  };
  const short = await exchange({ code, redirect_uri });
  const userToken = await exchange({ grant_type: "fb_exchange_token", fb_exchange_token: short });
  const choices = [];
  let after: string | undefined;
  do {
    const { data }: { data: any } = await axios.get(graph() + "/me/accounts", {
      headers: { Authorization: "Bearer " + userToken },
      params: { limit: 100, after, fields: "id,name,access_token" },
      timeout: 15000, maxRedirects: 0,
    });
    for (const page of data.data) {
      if (!page.id || !page.access_token) continue;
      choices.push({ providerAccountId: String(page.id), handle: page.name || String(page.id),
        accessToken: encryptToken(page.access_token) });
    }
    after = data.paging?.next && data.paging?.cursors?.after;
  } while (after && choices.length < 500);
  return choices;
}
