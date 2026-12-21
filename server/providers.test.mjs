import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { User } from "./models/User.ts";
import { Account } from "./models/Accounts.ts";
import { OAuthState } from "./models/OAuthState.ts";

Object.assign(process.env, {
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
  FRONTEND_URL: "https://app.example", CLOUDINARY_CLOUD_NAME: "test",
  ZERNIO_API_KEY: "test", X_CLIENT_ID: "id", X_CLIENT_SECRET: "secret",
  X_REDIRECT_URI: "https://api.example/twitter",
});
const { connect, callback } = await import("./controllers/providerController.ts");
const { connectZernio, syncZernio, publishZernio } = await import("./services/zernio.ts");
const { publishTwitter } = await import("./services/publishers/twitterPublisher.ts");
const { decryptToken } = await import("./utils/encryption.ts");
const mediaUrl = "https://res.cloudinary.com/test/image/upload/test.jpg";

test("twitter authorization and image publishing", async t => {
  let session, account, result, status;
  const calls = [];
  const user = { _id: "123456789012345678901234" };
  const params = { platform: "twitter" };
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
    if (url === mediaUrl) { assert.equal(opts.headers, undefined); return { data: Buffer.from("test") }; }
    throw new Error("Unexpected GET");
  });
  t.mock.method(axios, "post", (url, body, opts) => {
    calls.push({ url, body, opts });
    if (url.endsWith("/oauth2/token")) return { data: { access_token: "x", refresh_token: "refresh", expires_in: 7200 } };
    if (url.endsWith("/media/upload")) return { data: { data: { id: "media" } } };
    return { data: { id: "post", data: { id: "post" } } };
  });
  await connect({ user, params }, res);
  const auth = new URL(result.url);
  assert.equal(auth.searchParams.get("state"), session.state);
  assert.equal(auth.hostname, "x.com");
  assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
  const query = { code: "code", state: session.state };
  await callback({ params, query }, res);
  assert.equal(result, "https://app.example/accounts?connected=twitter");
  assert.equal(decryptToken(account.accessToken), "x");
  await callback({ params, query }, res);
  assert.equal(status, 400);
  account.tokenExpiresAt = new Date(0);
  await publishTwitter(account, { content: "caption", mediaUrl });
  const last = calls.at(-1);
  assert.equal(calls[1].body.get("grant_type"), "refresh_token");
  assert.equal(last.url, "https://api.x.com/2/tweets");
  assert.deepEqual(last.body.media.media_ids, ["media"]);
  await assert.rejects(publishTwitter(account, { mediaUrl: "https://other.example/image" }));
});

for (const platform of ["facebook", "instagram"]) {
  test(platform + " connects and posts only through Zernio", async t => {
    const user = { _id: "user", zernioProfileId: "profile" };
    let result, saved, body;
    const res = {
      set() { return this; }, status(n) { assert.fail(String(n)); },
      json(data) { result = data; },
    };
    t.mock.method(axios, "get", (url, opts) => {
      assert.equal(opts.headers.Authorization, "Bearer test");
      assert.equal(opts.params.profileId, "profile");
      if (url === "https://zernio.com/api/v1/connect/" + platform) {
        assert.equal(opts.params.redirect_url, "https://app.example/accounts?zernio=" + platform);
        return { data: { authUrl: "https://example.org/login" } };
      }
      assert.equal(url, "https://zernio.com/api/v1/accounts");
      return { data: { accounts: [
        { platform, _id: "other", profileId: "different" },
        { platform: "twitter", _id: "x" },
        { platform, _id: "z", profileId: { _id: "profile" }, username: "test" },
      ] } };
    });
    t.mock.method(Account, "findOneAndUpdate", (filter, update) => {
      assert.equal(filter.user, user._id);
      saved = update.$set;
    });
    await connectZernio(platform)({ user }, res);
    assert.equal(result.url, "https://example.org/login");
    await syncZernio(platform)({ user }, res);
    assert.equal(saved.zernioAccountId, "z");
    t.mock.method(axios, "post", (url, payload) => {
      assert.equal(url, "https://zernio.com/api/v1/posts");
      body = payload;
      return { data: { post: { _id: "post", status: "published" } } };
    });
    await publishZernio(saved, { content: "caption", mediaUrl });
    assert.deepEqual(body.platforms, [{ platform, accountId: "z" }]);
    assert.equal(body.publishNow, true);
    if (platform === "instagram") {
      assert.match(body.mediaItems[0].url, /c_pad/);
      await assert.rejects(publishZernio(saved, { content: "text" }), /requires an image/);
    } else {
      assert.equal(body.mediaItems[0].url, mediaUrl);
      await publishZernio(saved, { content: "text" });
      assert.equal(body.mediaItems, undefined);
    }
    await assert.rejects(publishZernio(saved, { mediaUrl: "https://other.example/image" }));
  });
}

test("new Zernio connections save the profile before redirecting", async t => {
  const user = { _id: "user" };
  t.mock.method(axios, "post", url => {
    assert.equal(url, "https://zernio.com/api/v1/profiles");
    return { data: { profile: { _id: "new" } } };
  });
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter._id, "user");
    return update.$set;
  });
  t.mock.method(axios, "get", (_, opts) => {
    assert.equal(opts.params.profileId, "new");
    return { data: { authUrl: "https://example.org/login" } };
  });
  let result;
  await connectZernio("facebook")({ user }, {
    set() { return this; }, json(value) { result = value; },
  });
  assert.equal(result.url, "https://example.org/login");
});

test("Zernio rejects missing links and failed publications", async t => {
  const post = { content: "caption" };
  await assert.rejects(publishZernio({ platform: "facebook", providerAccountId: "direct" }, post), /Reconnect/);
  t.mock.method(axios, "post", () => ({ data: { post: { _id: "id", status: "failed" } } }));
  await assert.rejects(publishZernio({ platform: "facebook", zernioAccountId: "z" }, post), /did not accept/);
});
