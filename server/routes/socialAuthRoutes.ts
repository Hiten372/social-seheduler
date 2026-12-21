import { connectZernio, syncZernio } from "../services/zernio.js";
import { callback, connect } from "../controllers/providerController.js";
import express from "express";
import {
  connectLinkedIn, linkedinCallback,
} from "../controllers/socialAuthController.js";
import { protect } from "../middlewares/authMiddleware.js";

const socialAuthRouter = express.Router();

socialAuthRouter.get("/linkedin/url", protect, connectLinkedIn);
socialAuthRouter.get("/linkedin/callback", linkedinCallback);

socialAuthRouter.get("/twitter/url", protect, connect);
socialAuthRouter.get("/twitter/callback", callback);
for (const platform of ["facebook", "instagram"] as const) {
  socialAuthRouter.get("/" + platform + "/url", protect, connectZernio(platform));
  socialAuthRouter.post("/" + platform + "/sync", protect, syncZernio(platform));
}

export default socialAuthRouter;
