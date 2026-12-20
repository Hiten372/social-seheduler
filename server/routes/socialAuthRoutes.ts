import express from "express";
import {
  connectLinkedIn, linkedinCallback,
} from "../controllers/socialAuthController.js";
import { protect } from "../middlewares/authMiddleware.js";

const socialAuthRouter = express.Router();

socialAuthRouter.get("/linkedin/url", protect, connectLinkedIn);
socialAuthRouter.get("/linkedin/callback", linkedinCallback);

export default socialAuthRouter;
