import { callback, choose, connect } from "../controllers/providerController.js";
import express from "express";
import {
  connectLinkedIn, linkedinCallback,
} from "../controllers/socialAuthController.js";
import { protect } from "../middlewares/authMiddleware.js";

const socialAuthRouter = express.Router();

socialAuthRouter.get("/linkedin/url", protect, connectLinkedIn);
socialAuthRouter.get("/linkedin/callback", linkedinCallback);

socialAuthRouter.get("/choices/:ticket", protect, choose);
socialAuthRouter.post("/choices/:ticket", protect, choose);
socialAuthRouter.param("platform", (_req, res, next, platform) => {
  if (["facebook", "instagram", "twitter"].includes(platform)) next();
  else res.sendStatus(404);
});
socialAuthRouter.get("/:platform/url", protect, connect);
socialAuthRouter.get("/:platform/callback", callback);

export default socialAuthRouter;
