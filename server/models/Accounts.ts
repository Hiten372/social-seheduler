import mongoose, { Schema, Document } from "mongoose";

// Supported social media platforms
export type Platform = "linkedin" | "instagram" | "facebook" | "twitter" | "linkedin_page" | "facebook_page" | "instagram_business";

// Account connection status
export type AccountStatus =
  | "connected"
  | "disconnected"
  | "expired"
  | "reconnect_required";

// TypeScript interface
export interface IAccount extends Document {
  user: mongoose.Types.ObjectId;
  platform: Platform;
  providerAccountId: string;
  zernioAccountId?: string;
  handle: string;
  displayName?: string;
  avatarUrl?: string;
  profileUrl?: string;
  accessToken?: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  refreshTokenExpiresAt?: Date;
  scopes: string[];
  status: AccountStatus;
  lastSyncedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

// Account Schema
const accountSchema = new Schema<IAccount>(
  {
    // Reference to the logged-in user
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Social media platform
    platform: {
      type: String,
      enum: ["linkedin", "instagram", "facebook", "twitter", "linkedin_page", "facebook_page", "instagram_business"],
      required: true,
    },

    zernioAccountId: String,

    // Unique account ID received from the platform
    providerAccountId: {
      type: String,
      required: true,
      trim: true,
    },

    // Social media username
    handle: {
      type: String,
      required: true,
      trim: true,
    },

    // Original account name
    displayName: {
      type: String,
      trim: true,
    },

    // Profile image
    avatarUrl: {
      type: String,
      default: "",
    },

    // Social media profile URL
    profileUrl: {
      type: String,
      default: "",
    },

    // Encrypted OAuth access token
    accessToken: {
      type: String,
      select: false,
    },

    // Encrypted OAuth refresh token
    refreshToken: {
      type: String,
      select: false,
    },

    // Access token expiry date
    tokenExpiresAt: {
      type: Date,
    },

    // Refresh token expiry date
    refreshTokenExpiresAt: {
      type: Date,
    },

    // Permissions granted by the user
    scopes: {
      type: [String],
      default: [],
    },

    // Account connection status
    status: {
      type: String,
      enum: ["connected", "disconnected", "expired", "reconnect_required"],
      default: "connected",
    },

    // Last account synchronization
    lastSyncedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,

    // Prevent tokens from appearing in JSON responses
    toJSON: {
      transform(_doc, ret) {
        Reflect.deleteProperty(ret, "accessToken");
        Reflect.deleteProperty(ret, "refreshToken");

        return ret;
      },
    },

    toObject: {
      transform(_doc, ret) {
        Reflect.deleteProperty(ret, "accessToken");
        Reflect.deleteProperty(ret, "refreshToken");

        return ret;
      },
    },
  },
);

// Prevent duplicate connections for the same user
accountSchema.index(
  {
    user: 1,
    platform: 1,
    providerAccountId: 1,
  },
  {
    unique: true,

    partialFilterExpression: {
      providerAccountId: {
        $type: "string",
      },
    },
  },
);

// Improve connected account queries
accountSchema.index({
  user: 1,
  status: 1,
});

// Improve token expiry queries
accountSchema.index({
  status: 1,
  tokenExpiresAt: 1,
});

// Export Account Model
export const Account = mongoose.model<IAccount>("Account", accountSchema);

export const activeProviders: mongoose.QueryFilter<IAccount>[] = [
  { platform: { $in: ["twitter", "linkedin"] }, providerAccountId: { $type: "string" } },
  { platform: "facebook", providerAccountId: { $type: "string" }, zernioAccountId: { $exists: false } },
  { platform: "instagram", zernioAccountId: { $type: "string" } },
];
