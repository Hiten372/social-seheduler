import { Response } from "express";
import { Account } from "../models/Accounts.js";
import { AuthRequest } from "../middlewares/authMiddleware.js";
import crypto from "node:crypto";
import { OAuthState } from "../models/OAuthState.js";
import axios from "axios";
import { Request } from "express";
import { encryptToken } from "../utils/encryption.js";

export const connectLinkedIn = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const missing = [
      "LINKEDIN_CLIENT_ID",
      "LINKEDIN_CLIENT_SECRET",
      "LINKEDIN_REDIRECT_URI",
      "FRONTEND_URL",
    ].filter(name => !process.env[name]?.trim());
    if (missing.length) {
      console.error("Missing LinkedIn OAuth settings:", missing.join(", "));
      res.status(503).json({ message: "LinkedIn OAuth is not configured" });
      return;
    }
    const state = crypto
      .randomBytes(32)
      .toString("hex");

    await OAuthState.create({
      user: req.user._id,
      platform: "linkedin",
      state,
      expiresAt: new Date(Date.now() + 600000),
    });

    const params = new URLSearchParams({
      response_type: "code",
      client_id: process.env.LINKEDIN_CLIENT_ID!,
      redirect_uri: process.env.LINKEDIN_REDIRECT_URI!,
      scope: "openid profile w_member_social",
      state,
    });

    const url =
      "https://www.linkedin.com/oauth/v2/authorization?" +
      params.toString();

    res.json({ url });
  } catch {
    res.status(500).json({
      message: "Unable to connect LinkedIn",
    });
  }
};

export const linkedinCallback = async (
  req: Request,
  res: Response
): Promise<void> => {
  const frontend = process.env.FRONTEND_URL!;

  try {
    const { code, state, error } = req.query;

    if (typeof state !== "string") {
      res.status(400).send("Invalid OAuth state");
      return;
    }

    const session = await OAuthState.findOneAndDelete({
      state,
      platform: "linkedin",
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      res.status(400).send("Expired OAuth request");
      return;
    }

    if (error || typeof code !== "string") {
      res.redirect(
        `${frontend}/accounts?error=authorization_failed`
      );
      return;
    }

    const tokenResponse = await axios.post(
      "https://www.linkedin.com/oauth/v2/accessToken",
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: process.env.LINKEDIN_CLIENT_ID!,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
        redirect_uri: process.env.LINKEDIN_REDIRECT_URI!,
      }),
      {
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded",
        },
        timeout: 15000,
      }
    );

    const {
      access_token,
      refresh_token,
      expires_in,
    } = tokenResponse.data;

    const profileResponse = await axios.get(
      "https://api.linkedin.com/v2/userinfo",
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
        timeout: 15000,
      }
    );

    const profile = profileResponse.data;

    if (typeof profile.sub !== "string" || !profile.sub || !access_token || !(expires_in > 0)) {
      throw new Error("Invalid provider response");
    }

    await Account.findOneAndUpdate(
      {
        user: session.user,
        platform: "linkedin",
        providerAccountId: profile.sub,
      },
      {
        $set: {
          handle: profile.name || "LinkedIn User",
          avatarUrl: profile.picture,
          accessToken: encryptToken(access_token),

          ...(refresh_token && {
            refreshToken: encryptToken(refresh_token),
          }),

          tokenExpiresAt: new Date(
            Date.now() + expires_in * 1000
          ),

          status: "connected",
        },
        ...(!refresh_token && {
          $unset: { refreshToken: 1 },
        }),
      },
      {
        upsert: true,
        runValidators: true,
      }
    );

    res.redirect(
      `${frontend}/accounts?connected=linkedin`
    );
  } catch {
    res.redirect(
      `${frontend}/accounts?error=connection_failed`
    );
  }
};
