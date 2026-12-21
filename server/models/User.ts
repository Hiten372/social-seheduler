import mongoose from "mongoose";
const UserSchema = new mongoose.Schema(
  {
    zernioProfileId: String,
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    name: { type: String, required: true },
  },
  { timestamps: true },
);

export const User = mongoose.model("User", UserSchema);
