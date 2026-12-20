import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { Account } from "./models/Accounts.ts";
import { OAuthState } from "./models/OAuthState.ts";

Object.assign(process.env, {
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
  LINKEDIN_CLIENT_ID: "test",
  LINKEDIN_CLIENT_SECRET: "secret",
  FRONTEND_URL: "https://app.example",
  LINKEDIN_REDIRECT_URI: "https://api.example/api/oauth/linkedin/callback",
  CLOUDINARY_CLOUD_NAME: "example",
});
const { connectLinkedIn, linkedinCallback } =
  await import("./controllers/socialAuthController.ts");
const { publishLinkedIn, publishingError } =
  await import("./services/publishers/linkedinPublisher.ts");

test("LinkedIn consent, one-time callback and member publishing", async (t) => {
  let session, account, redirect, status, url;
  const res = {
    json(data) {
      url = new URL(data.url);
    },
    redirect(value) {
      redirect = value;
    },
    status(code) {
      status = code;
      return this;
    },
    send() {},
  };
  t.mock.method(OAuthState, "create", (data) => {
    session = data;
  });
  t.mock.method(OAuthState, "findOneAndDelete", (query) => {
    if (
      query.state !== session?.state ||
      session.expiresAt <= query.expiresAt.$gt
    )
      return null;
    const result = session;
    session = null;
    return result;
  });
  t.mock.method(Account, "findOneAndUpdate", (filter, update) => {
    account = { ...filter, ...update.$set };
  });
  const posts = [];
  t.mock.method(axios, "post", (endpoint, body, options) => {
    if (endpoint.endsWith("/accessToken"))
      return { data: { access_token: "test-token", expires_in: 3600 } };
    if (endpoint.includes("registerUpload"))
      return {
        data: {
          value: {
            asset: "urn:li:digitalmediaAsset:123",
            uploadMechanism: {
              "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest": {
                uploadUrl: "https://api.linkedin.com/upload",
              },
            },
          },
        },
      };
    assert.equal(endpoint, "https://api.linkedin.com/v2/ugcPosts");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    posts.push(body);
    return { status: 201 };
  });
  t.mock.method(axios, "get", (endpoint) => ({
    data: endpoint.includes("userinfo")
      ? { sub: "member" }
      : Buffer.from("image"),
  }));
  const put = t.mock.method(axios, "put", () => ({}));
  await connectLinkedIn({ user: { _id: "owner" } }, res);
  assert.match(url.searchParams.get("scope"), /w_member_social/);
  const req = { query: { state: url.searchParams.get("state"), code: "code" } };
  await linkedinCallback(req, res);
  assert.equal(redirect, "https://app.example/accounts?connected=linkedin");
  assert.equal(account.user, "owner");
  assert.notEqual(account.accessToken, "test-token");
  await linkedinCallback(req, res);
  assert.equal(status, 400);
  await publishLinkedIn(account, { content: "test" });
  assert.equal(posts[0].author, "urn:li:person:member");
  await publishLinkedIn(account, {
    mediaUrl: "https://res.cloudinary.com/example/image/upload/test.jpg",
  });
  assert.equal(put.mock.callCount(), 1);
  assert.equal(
    posts[1].specificContent["com.linkedin.ugc.ShareContent"]
      .shareMediaCategory,
    "IMAGE",
  );
  await assert.rejects(
    publishLinkedIn(account, { mediaUrl: "https://example.com/image" }),
  );
  await assert.rejects(
    publishLinkedIn({ ...account, tokenExpiresAt: new Date(0) }, {}),
  );
  assert.equal(posts.length, 2);
});

test("422 errors identify duplicates, fields and upload stages without exposing raw responses", () => {
  const failure = (message, method = "post") => publishingError({
    isAxiosError: true, config: { method },
    response: { status: 422, data: { message, serviceErrorCode: 100 } },
  }).message;
  assert.match(failure("Content is a duplicate of urn:li:share:123"), /Duplicate content/);
  assert.match(failure("Invalid shareCommentary"), /shareCommentary.*100/);
  assert.match(failure("invalid", "put"), /image upload/);
  assert.doesNotMatch(failure("private post content"), /private/);
});

test("two scheduler workers only send one LinkedIn request for a due post", async t => {
  const { default: cron } = await import("node-cron");
  const { initScheduler } = await import("./services/schedulerService.ts");
  const { Post } = await import("./models/Post.ts");
  const { ActivityLog } = await import("./models/ActivityLog.ts");
  const { encryptToken } = await import("./utils/encryption.ts");
  let tick;
  t.mock.method(cron, "schedule", (_, fn) => { tick = fn; });
  const post = { _id: "post", status: "scheduled", platforms: ["linkedin"], content: "Test", save() {} };
  t.mock.method(Post, "find", () => ({ select: () => [post] }));
  t.mock.method(Post, "findOneAndUpdate", (filter, update) => {
    if (filter._id !== post._id || filter.status !== post.status) return null;
    return Object.assign(post, update.$set);
  });
  t.mock.method(Account, "find", () => ({ select: () => [{
    platform: "linkedin", providerAccountId: "member",
    accessToken: encryptToken("test"), tokenExpiresAt: new Date(Date.now() + 60000),
  }] }));
  const publish = t.mock.method(axios, "post", () => ({ status: 201 }));
  const log = t.mock.method(ActivityLog, "create", () => ({}));
  initScheduler();
  await Promise.all([tick(), tick()]);
  assert.equal(publish.mock.callCount(), 1);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(post.status, "published");
});
