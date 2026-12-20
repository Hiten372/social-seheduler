import { publishLinkedIn, publishingError } from "./publishers/linkedinPublisher.js";
import cron from "node-cron";
import { Post } from "../models/Post.js";
import { Account } from "../models/Accounts.js";
import { ActivityLog } from "../models/ActivityLog.js";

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
          if (!post.platforms.length || post.platforms.some(p => p !== "linkedin")) {
            throw new Error("Only LinkedIn member posts are supported");
          }
          const accounts = await Account.find({
            user: post.user,
            platform: "linkedin",
            providerAccountId: { $type: "string" },
            status: "connected",
          }).select({ "+accessToken": 1 });
          if (!accounts.length) {
            throw new Error("Connect LinkedIn before publishing");
          }
          const jobs = accounts.map(async account => {
            try {
              await publishLinkedIn(account, post);
            } catch (error: any) {
              if (error.response?.status === 401 || account.tokenExpiresAt && account.tokenExpiresAt <= new Date()) {
                await Account.updateOne({ _id: account._id, accessToken: account.accessToken },
                  { $set: { status: "reconnect_required" } });
                throw new Error("Reconnect LinkedIn before publishing");
              }
              throw publishingError(error);
            }
          });
          const results = await Promise.allSettled(jobs);
          const failure = results.find(r => r.status === "rejected");
          if (failure?.status === "rejected") {
            throw new Error(failure.reason.message + (jobs.length > 1 ? ". Check other LinkedIn accounts before retrying." : ""));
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
            console.error("LinkedIn accepted the post but recording publication failed", post._id, err.message);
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
