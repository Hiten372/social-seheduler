import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { User } from "./models/User.ts";
import { Account } from "./models/Accounts.ts";
import { OAuthState } from "./models/OAuthState.ts";

Object.assign(process.env, {
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
  FRONTEND_URL: "https://app.example", CLOUDINARY_CLOUD_NAME: "test",
  META_APP_ID: "id", META_APP_SECRET: "secret", FACEBOOK_REDIRECT_URI: "https://api.example/facebook",
  ZERNIO_API_KEY: "test", X_CLIENT_ID: "id", X_CLIENT_SECRET: "secret",
  X_REDIRECT_URI: "https://api.example/twitter",
});
const { publishFacebook } = await import("./services/publishers/facebookPublisher.ts");
const { connect, callback, choose } = await import("./controllers/providerController.ts");
const { connectZernio, syncZernio, publishZernio, disconnectZernio } = await import("./services/zernio.ts");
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

const base = "https://api.zernio.com/v2";
const insta = { platform: "instagram", zernioAccountId: "z" };
const post = { _id: "post", content: "caption", mediaUrl };

test("Instagram creates a v2 profile and hosted connection", async t => {
  const user = { _id: "user" };
  t.mock.method(axios, "post", (url, body, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer test");
    if (url === base + "/profiles") {
      assert.equal(opts.headers["Idempotency-Key"], "profile-user");
      return { data: { id: "profile" } };
    }
    assert.equal(url, base + "/connections");
    assert.deepEqual(body, { profileId: "profile", platform: "instagram",
      redirectUrl: "https://app.example/accounts?zernio=instagram" });
    return { data: { id: "c", authUrl: "https://example.org/login" } };
  });
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter._id, user._id);
    return update.$set;
  });
  let result;
  await connectZernio({ user }, { set() { return this; }, json(data) { result = data; } });
  assert.equal(result.url, "https://example.org/login");
});

test("Instagram verifies connection ownership and follows v2 account cursors", async t => {
  const user = { _id: "user", zernioProfileId: "profile" };
  const req = { user, body: { connectionId: "c" } };
  let profileId = "other", saved, status;
  const res = { status(n) { status = n; return this; }, json() {} };
  t.mock.method(axios, "get", (url, opts) => {
    const account = { profileId, platform: "instagram", status: "connected", isActive: true };
    if (url === base + "/connections/c") return { data: { ...account, id: "c", accountIds: ["z"] } };
    assert.equal(url, base + "/accounts");
    assert.equal(opts.params.profileId, user.zernioProfileId);
    if (!opts.params.cursor) return { data: { data: [{ ...account, id: "other" }],
      pagination: { hasMore: true, nextCursor: "next" } } };
    assert.equal(opts.params.cursor, "next");
    return { data: { data: [{ ...account, id: "z" }], pagination: { hasMore: false } } };
  });
  t.mock.method(Account, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter.user, user._id);
    saved = update.$set;
  });
  await syncZernio(req, res);
  assert.equal(status, 409);
  assert.equal(saved, undefined);
  profileId = "profile";
  await syncZernio(req, res);
  assert.equal(saved.zernioAccountId, "z");
});

test("Instagram publishing waits for the Location job and reuses the post key", async t => {
  let polls = 0;
  t.mock.method(axios, "post", (url, body, opts) => {
    assert.equal(url, base + "/posts");
    assert.equal(opts.headers["Idempotency-Key"], "instagram-post");
    assert.deepEqual(body.platforms, [{ platform: "instagram", accountId: "z" }]);
    assert.equal(body.publishNow, true);
    assert.match(body.mediaItems[0].url, /c_pad/);
    return { status: 202, headers: { location: "/v2/jobs/j" }, data: { id: "post" } };
  });
  t.mock.method(axios, "get", url => {
    assert.equal(url, base + "/jobs/j");
    return { data: { id: "j", status: ["running", "succeeded", "failed"][polls++] } };
  });
  await publishZernio(insta, post);
  assert.equal(polls, 2);
  await assert.rejects(publishZernio(insta, post), /job failed/);
  await assert.rejects(publishZernio({ ...insta, platform: "facebook" }, post), /Reconnect/);
  await assert.rejects(publishZernio(insta, { ...post, mediaUrl: null }), /requires an image/);
  await assert.rejects(publishZernio(insta, { ...post, mediaUrl: "https://other.example/image" }));
});

test("Instagram disconnect waits for the deletion job", async t => {
  t.mock.method(axios, "delete", (url, opts) => {
    assert.equal(url, base + "/accounts/z");
    assert.equal(opts.headers["Idempotency-Key"], "disconnect-link-z");
    return { status: 202, data: { id: "delete" } };
  });
  t.mock.method(axios, "get", url => {
    assert.equal(url, base + "/jobs/delete");
    return { data: { id: "delete", status: "failed" } };
  });
  await assert.rejects(disconnectZernio("z", "link"), /job failed/);
});

test("v2 rate limits expose retry metadata without the raw response", async t => {
  t.mock.method(axios, "post", () => {
    throw { isAxiosError: true, response: { status: 429, headers: { "retry-after": "15" },
      data: { error: { code: "rate_limited", retryable: true, requestId: "req", message: "private" } } } };
  });
  let result;
  await connectZernio({ user: { zernioProfileId: "profile" } }, {
    set(name, value) { assert.equal(name, "Retry-After"); assert.equal(value, "15"); },
    status(code) { assert.equal(code, 429); return this; },
    json(data) { result = data; },
  });
  assert.equal(result.requestId, "req");
  assert.equal(result.retryable, true);
  assert.doesNotMatch(result.message, /private/);
});

test("Facebook Login selects a Page and publishes through Graph API", async t => {
  const user = { _id: "123456789012345678901234" };
  const params = { platform: "facebook" };
  let session, result, account;
  const res = {
    set() { return this; }, json(data) { result = data; }, redirect(url) { result = url; },
  };
  t.mock.method(OAuthState, "create", data => { session = new OAuthState(data); });
  t.mock.method(OAuthState, "findOneAndDelete", filter => {
    assert.equal(filter.platform, session.platform);
    assert.equal(filter.state, session.state);
    return session;
  });
  t.mock.method(Account, "findOneAndUpdate", (filter, update) => { account = { ...filter, ...update.$set }; });
  t.mock.method(axios, "get", url => {
    assert.equal(new URL(url).hostname, "graph.facebook.com");
    if (url.endsWith("/oauth/access_token")) return { data: { access_token: "userToken" } };
    assert.ok(url.endsWith("/me/accounts"));
    return { data: { data: [
      { id: "1", name: "First", access_token: "first" },
      { id: "2", name: "Second", access_token: "second" },
    ] } };
  });
  await connect({ user, params }, res);
  const url = new URL(result.url);
  assert.equal(url.hostname, "www.facebook.com");
  assert.equal(url.searchParams.get("scope"), "pages_show_list,pages_read_engagement,pages_manage_posts");
  await callback({ params, query: { state: session.state, code: "code" } }, res);
  const ticket = new URL(result).searchParams.get("choose");
  await choose({ user, params: { ticket }, method: "POST", body: { id: "2" } }, res);
  assert.equal(decryptToken(account.accessToken), "second");
  const paths = [];
  t.mock.method(axios, "post", (url, body, opts) => {
    assert.equal(new URL(url).hostname, "graph.facebook.com");
    assert.equal(opts.headers.Authorization, "Bearer second");
    paths.push(new URL(url).pathname.split("/").slice(-2).join("/"));
    return { data: { id: "posted" } };
  });
  await publishFacebook(account, { content: "text" });
  await publishFacebook(account, { content: "caption", mediaUrl });
  assert.deepEqual(paths, ["2/feed", "2/photos"]);
});
