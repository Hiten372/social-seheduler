import mongoose from "mongoose";

const postSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image", "video"] },
    platforms: [
      {
        type: String,
        enum: [
          "twitter",
          "linkedin",
          "facebook",
          "instagram",
          "facebook_page",
          "linkedin_page",
          "instagram_business",
        ],
      },
    ],
    scheduledFor: { type: Date, required: true },
    status: {
      type: String,
      enum: ["draft", "scheduled", "publishing", "published", "failed"],
      default: "scheduled",
    },
    requestId: {
      type: String,
      default: undefined,
    },
  },
  { timestamps: true },
);
postSchema.index(
  { user: 1, requestId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      requestId: { $type: "string" },
    },
  },
);
export const Post = mongoose.model("Post", postSchema);
