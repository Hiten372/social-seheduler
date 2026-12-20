import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { Account } from "./models/Accounts.ts";
import { OAuthState } from "./models/OAuthState.ts";

Object.assign(process.env, {
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
  FRONTEND_URL: "https://app.example", CLOUDINARY_CLOUD_NAME: "test",
  META_APP_ID: "id", META_APP_SECRET: "secret", X_CLIENT_ID: "id", X_CLIENT_SECRET: "secret",
  X_REDIRECT_URI: "https://api.example/twitter", FACEBOOK_REDIRECT_URI: "https://api.example/facebook",
  INSTAGRAM_REDIRECT_URI: "https://api.example/instagram",
});
const { connect, callback, choose } = await import("./controllers/providerController.ts");
const { publishFacebook } = await import("./services/publishers/facebookPublisher.ts");
const { publishInstagram } = await import("./services/publishers/instagramPublisher.ts");
const { publishTwitter } = await import("./services/publishers/twitterPublisher.ts");
const publishers = { facebook: publishFacebook, instagram: publishInstagram, twitter: publishTwitter };
const { decryptToken } = await import("./utils/encryption.ts");
const mediaUrl = "https://res.cloudinary.com/test/image/upload/test.jpg";

for (const platform of ["twitter", "facebook", "instagram"]) {
  test(platform + " authorization and image publishing", async t => {
    let session, account, result, status;
    const calls = [];
    const user = { _id: "123456789012345678901234" };
    const params = { platform };
    const res = {
      set() { return this; }, status(n) { status = n; return this; },
      send() {}, json(value) { result = value; }, redirect(url) { result = url; },
    };
    t.mock.method(OAuthState, "create", data => { session = new OAuthState(data); });
    t.mock.method(OAuthState, "findOne", () => session);
    t.mock.method(OAuthState, "findOneAndDelete", filter => {
      if (!session || filter.state !== session.state) return null;
      const found = session;
      session = null;
      return found;
    });
    t.mock.method(Account, "findOneAndUpdate", (filter, update) => { account = { ...filter, ...update.$set }; });
    t.mock.method(Account, "updateOne", () => ({ matchedCount: 1 }));
    t.mock.method(axios, "get", (url, opts) => {
      if (url.endsWith("/users/me")) return { data: { data: { id: "x1", username: "test" } } };
      if (url.includes("/oauth/access_token")) return { data: { access_token: "meta" } };
      if (url.endsWith("/me/accounts")) return { data: { data: [
        { id: "1", name: "Page", access_token: "page", instagram_business_account: { id: "3", username: "gram" } },
        { id: "2", name: "Other", access_token: "other" },
      ] } };
      if (url === mediaUrl) { assert.equal(opts.headers, undefined); return { data: Buffer.from("test") }; }
      if (url.endsWith("/container")) return { data: { status_code: "FINISHED" } };
      throw new Error("Unexpected GET");
    });
    t.mock.method(axios, "post", (url, body, opts) => {
      calls.push({ url, body, opts });
      if (url.endsWith("/oauth2/token")) return { data: { access_token: "x", refresh_token: "refresh", expires_in: 7200 } };
      if (url.endsWith("/media")) return { data: { id: "container" } };
      if (url.endsWith("/media/upload")) return { data: { data: { id: "media" } } };
      return { data: { id: "post", data: { id: "post" } } };
    });
    await connect({ user, params }, res);
    const auth = new URL(result.url);
    assert.equal(auth.searchParams.get("state"), session.state);
    if (platform === "twitter") assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
    const query = { code: "code", state: session.state };
    await callback({ params, query }, res);
    if (platform === "facebook") {
      assert.ok(result.includes("?choose="));
      const ticket = new URL(result).searchParams.get("choose");
      const request = { user, params: { ticket } };
      await choose({ ...request, method: "GET" }, res);
      assert.deepEqual(result.choices, [{ id: "1", handle: "Page" }, { id: "2", handle: "Other" }]);
      await choose({ ...request, method: "POST", body: { id: "1" } }, res);
    } else assert.equal(result, "https://app.example/accounts?connected=" + platform);
    assert.equal(decryptToken(account.accessToken), { twitter: "x", facebook: "page", instagram: "meta" }[platform]);
    await callback({ params, query }, res);
    assert.equal(status, 400);
    if (platform === "twitter") account.tokenExpiresAt = new Date(0);
    await publishers[platform](account, { content: "caption", mediaUrl });
    const last = calls.at(-1);
    if (platform === "twitter") {
      assert.equal(calls[1].body.get("grant_type"), "refresh_token");
      assert.equal(last.url, "https://api.x.com/2/tweets");
      assert.deepEqual(last.body.media.media_ids, ["media"]);
    } else if (platform === "facebook") {
      assert.ok(last.url.endsWith("/1/photos"));
      assert.equal(last.body.get("url"), mediaUrl);
      await publishers[platform](account, { content: "text" });
      assert.ok(calls.at(-1).url.endsWith("/1/feed"));
    } else {
      assert.ok(last.url.endsWith("/3/media_publish"));
      assert.equal(last.body.get("creation_id"), "container");
      await assert.rejects(publishers[platform](account, { content: "text" }), /requires an image/);
    }
    await assert.rejects(publishers[platform](account, { mediaUrl: "https://other.example/image" }));
  });
}
