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
  choices: [{
    _id: false,
    providerAccountId: { type: String, required: true },
    handle: { type: String, required: true },
    accessToken: { type: String, required: true },
  }],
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