import mongoose from "mongoose";

const oauthStateSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  state: {
    type: String,
    required: true,
    unique: true,
  },

  platform: {
    type: String,
    required: true,
  },

  verifier: String,
  expiresAt: {
    type: Date,
    required: true,
    expires: 0,
  },
});

export const OAuthState = mongoose.model(
  "OAuthState",
  oauthStateSchema
);