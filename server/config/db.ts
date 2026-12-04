import mongoose from "mongoose";

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    mongoose.connection.on("connected", () => {
      console.log("MongoDB connected successfully");
    });

    await mongoose.connect(mongoUri);
  } catch (err: any) {
    console.error("Error connecting to MongoDB:", err.message || err);
    process.exit(1);
  }
};

export default connectDB;
