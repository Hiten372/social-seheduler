import axios from "axios";
import { Account, type IAccount } from "../../models/Accounts.js";
import { decryptToken, encryptToken } from "../../utils/encryption.js";

export async function xTokens(params: Record<string, string>) {
  const { data } = await axios.post("https://api.x.com/2/oauth2/token",
    new URLSearchParams(params), {
      auth: { username: process.env.X_CLIENT_ID!, password: process.env.X_CLIENT_SECRET! },
      timeout: 15000, maxRedirects: 0,
    });
  if (!data.access_token || !(data.expires_in > 0)) throw new Error("Invalid X token response");
  return {
    accessToken: encryptToken(data.access_token),
    refreshToken: data.refresh_token ? encryptToken(data.refresh_token) : undefined,
    tokenExpiresAt: new Date(Date.now() + data.expires_in * 1000),
  };
}

export async function xAccess(account: IAccount) {
  if (account.tokenExpiresAt && account.tokenExpiresAt.getTime() > Date.now() + 60000) {
    return decryptToken(account.accessToken!);
  }
  if (!account.refreshToken) throw new Error("Reconnect X");
  const tokens = await xTokens({ grant_type: "refresh_token", refresh_token: decryptToken(account.refreshToken) });
  const updated = await Account.updateOne({ _id: account._id, refreshToken: account.refreshToken }, {
    $set: { ...tokens, refreshToken: tokens.refreshToken || account.refreshToken },
  });
  if (!updated.matchedCount) throw new Error("X account changed during refresh");
  return decryptToken(tokens.accessToken);
}
