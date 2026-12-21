import { connectZernio, syncZernio } from "../services/zernio.js";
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
socialAuthRouter.get("/instagram/url", protect, connectZernio);
socialAuthRouter.post("/instagram/sync", protect, syncZernio);
socialAuthRouter.param("platform", (_req, res, next, platform) => {
  if (["facebook", "twitter"].includes(platform)) next();
  else res.sendStatus(404);
});
socialAuthRouter.get("/:platform/url", protect, connect);
socialAuthRouter.get("/:platform/callback", callback);

export default socialAuthRouter;
