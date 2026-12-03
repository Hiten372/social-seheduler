import cron from "node-cron";
import { Post } from "../models/Post.js";
import { Account } from "../models/Accounts.js";
import zernio from "../config/zernio.js";
import { ActivityLog } from "../models/ActivityLog.js";

const prepareInstagramImage = (mediaUrl: string): string => {
  // Only transform Cloudinary images
  if (!mediaUrl.includes("res.cloudinary.com")) {
    return mediaUrl;
  }

  // Avoid applying the transformation twice
  if (mediaUrl.includes("c_pad,w_1080,h_1350")) {
    return mediaUrl;
  }

  // Fit the entire image inside a 4:5 canvas.
  // Padding is added instead of cropping.
  return mediaUrl.replace(
    "/upload/",
    "/upload/c_pad,w_1080,h_1350,b_rgb:000000/",
  );
};

export const initScheduler = () => {
  cron.schedule("* * * * * ", async () => {
    try {
      const now = new Date();
      const postsToPublish = await Post.find({
        status: "scheduled",
        scheduledFor: { $lte: now },
      });
      for (const post of postsToPublish) {
        try {
          const accounts = await Account.find({
            user: post.user,
            platform: { $in: post.platforms },
            status: "connected",
            zernioAccountId: { $exists: true },
          });
          if (accounts.length === 0) {
            console.log(
              `No conneted Zernio accounts found for post ${post._id}`,
            );
            post.status = "failed";
            await post.save();

            await ActivityLog.create({
              user: post.user,
              actionType: "POST_FAILED",
              description:
                "Post could not be published because no connected social media accounts were found.",
              relatedPost: post._id,
            });

            continue;
          }
          const zernioPlatforms = accounts.map((acc) => ({
            platform: acc.platform as any,
            accountId: acc.zernioAccountId!,
          }));
          const payload = {
            content: post.content,
            publishNow: true,
            ...(post.mediaUrl
              ? {
                  mediaItems: [
                    {
                      type: post.mediaType || "image",
                      url:
                        post.mediaType === "image" &&
                        accounts.some((acc) => acc.platform === "instagram")
                          ? prepareInstagramImage(post.mediaUrl)
                          : post.mediaUrl,
                    },
                  ],
                }
              : {}),
            platforms: zernioPlatforms,
          };
          console.log(
            `Publishing post ${post._id} to  Zernio with media: ${post.mediaUrl || "none"}`,
          );

          const response = await zernio.posts.createPost({ body: payload });
          const publishedPost = (response.data as any)?.post || response.data;
          if (!publishedPost) {
            throw new Error("Failed to get post object from Zernio response");
          }
          console.log(
            `Zernio post created: ${publishedPost._id || publishedPost.id}`,
          );

          post.status = "published";
          await post.save();
          await ActivityLog.create({
            user: post.user,
            actionType: "POST_PUBLISHED",
            description: `Published post to ${accounts.map((a) => a.platform).join(", ")}`,
            relatedPost: post._id,
          });
        } catch (err: any) {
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
  });
  console.log("Scheduler service initialized.");
};
