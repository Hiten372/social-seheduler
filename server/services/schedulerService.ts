import { publishFacebook } from "./publishers/facebookPublisher.js";
import axios from "axios";
import { publishZernio } from "./zernio.js";
import { publishLinkedIn, publishingError } from "./publishers/linkedinPublisher.js";
import { publishTwitter } from "./publishers/twitterPublisher.js";
import cron from "node-cron";
import { Post } from "../models/Post.js";
import { Account, activeProviders } from "../models/Accounts.js";
import { ActivityLog } from "../models/ActivityLog.js";

const publishers = {
  facebook: publishFacebook,
  instagram: publishZernio,
  linkedin: publishLinkedIn,
  twitter: publishTwitter,
};

export const initScheduler = () => {
  cron.schedule("* * * * * ", async () => {
    try {
      const now = new Date();
      const due = {
        status: "scheduled" as const,
        scheduledFor: { $lte: now },
      };
      const postsToPublish = await Post.find(due).select("_id");
      for (const candidate of postsToPublish) {
        // Local and hosted workers can see the same queue. Only the winner sends.
        const post = await Post.findOneAndUpdate(
          { _id: candidate._id, ...due },
          { $set: { status: "publishing" } },
          { returnDocument: "after" },
        );
        if (!post) continue;
        try {
          const platforms = [...new Set(post.platforms)];
          if (!platforms.length || platforms.some(p => !Object.prototype.hasOwnProperty.call(publishers, p))) {
            throw new Error("Unsupported publishing destination");
          }
          const accounts = await Account.find({
            user: post.user,
            platform: { $in: platforms },
            $or: activeProviders,
            status: "connected",
          }).select({ "+accessToken": 1, "+refreshToken": 1 });
          const jobs = platforms.map(async platform => {
            const matches = accounts.filter(a => a.platform === platform);
            if (matches.length !== 1) throw new Error("Connect exactly one account");
            const account = matches[0];
            try {
              const publish = publishers[platform as keyof typeof publishers];
              await publish(account, post);
            } catch (error: any) {
              const code = error.response?.data?.error?.code;
              if (!account.zernioAccountId && (error.response?.status === 401 || code === 190 ||
                  error.response?.data?.error === "invalid_grant" ||
                  (platform === "linkedin" && account.tokenExpiresAt && account.tokenExpiresAt <= new Date()))) {
                await Account.updateOne({ _id: account._id, accessToken: account.accessToken },
                  { $set: { status: "reconnect_required" } });
                throw new Error("Reconnect " + platform + " before publishing");
              }
              if (platform === "linkedin") throw publishingError(error);
              if (axios.isAxiosError(error)) {
                throw new Error(error.response ? "HTTP " + error.response.status +
                  (Number.isInteger(code) ? " (code " + code + ")" : "") : "Provider unavailable");
              }
              throw error;
            }
          });
          const results = await Promise.allSettled(jobs);
          if (results.some(result => result.status === "rejected")) {
            throw new Error(results.map((r, i) => platforms[i] + " - " +
              (r.status === "fulfilled" ? "published" : r.reason.message)).join(", "));
          }
          post.status = "published";
          await post.save();
          await ActivityLog.create({
            user: post.user,
            actionType: "POST_PUBLISHED",
            description: `Published post to ${accounts.map((a) => a.platform).join(", ")}`,
            relatedPost: post._id,
          });
        } catch (err: any) {
          if (post.status === "published") {
            console.error("Providers accepted the post but recording publication failed", post._id, err.message);
            continue;
          }
          console.error(
            `Failed to publish post ${post._id}:`,
            err?.response?.data || err?.message,
          );

          post.status = "failed";
          await post.save();

          await ActivityLog.create({
            user: post.user,
            actionType: "POST_FAILED",
            description: `Failed to publish post: ${
              err?.response?.data?.message ||
              err?.message ||
              "Unknown publishing error"
            }`,
            relatedPost: post._id,
          });
        }
      }
      if (postsToPublish.length > 0) {
        console.log(
          `Evaluated ${postsToPublish.length} posts at ${now.toISOString()}`,
        );
      }
    } catch (error) {
      console.error("Error in scheduler:", error);
    }
  }, { noOverlap: true });
  console.log("Scheduler service initialized.");
};
