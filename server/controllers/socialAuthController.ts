import { Response } from "express";
import zernio from "../config/zernio.js";
import { User } from "../models/User.js";
import { Account } from "../models/Accounts.js";
import { AuthRequest } from "../middlewares/authMiddleware.js";

// HElper to ensure user has a Zernioa Profile.

export const getCreateZernioProfile = async (user: any): Promise<string> => {
  try {
    // 1. Validate the authenticated user
    if (!user?._id) {
      throw new Error("Authenticated user is missing");
    }

    // 2. Get existing Zernio profiles
    const result = await zernio.profiles.listProfiles();

    console.log(
      "Zernio listProfiles response:",
      JSON.stringify(result.data, null, 2),
    );

    const data = result.data as any;

    const profiles: any[] = Array.isArray(data)
      ? data
      : data?.profiles || data?.data || [];

    // 3. Use an existing profile if available
    const existingProfile = profiles.find(
      (profile) => profile?._id || profile?.id,
    );

    if (existingProfile) {
      const profileId = existingProfile._id || existingProfile.id;

      await User.findByIdAndUpdate(user._id, {
        zernioProfileId: profileId,
      });

      return profileId;
    }

    // 4. Create a new profile if none exists
    const createResult = await zernio.profiles.createProfile({
      body: {
        name: `${user.name || user.email}'s workspace`,
      } as any,
    });

    console.log(
      "Zernio createProfile response:",
      JSON.stringify(createResult.data, null, 2),
    );

    const created = (createResult.data as any)?.profile || createResult.data;

    const profileId = created?._id || created?.id;

    if (!profileId) {
      throw new Error("Zernio created no profile ID. Check the API response.");
    }

    await User.findByIdAndUpdate(user._id, {
      zernioProfileId: profileId,
    });

    return profileId;
  } catch (error: any) {
    console.error("getORCreateZernioProfile Error:", error?.message || error);

    throw error;
  }
};

// Generate OAuth authorization URL
//Get /api/auth/:platform
export const generateAuthUrl = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { platform } = req.params;
    const profileId = await getCreateZernioProfile(req.user);
    const origin = req.headers.origin;
    const redirectUrl = `${origin}/accounts`;
    const result = await zernio.connect.getConnectUrl({
      path: { platform: platform as any },
      query: {
        profileId,
        redirect_url: redirectUrl,
      },
    });
    const data = result.data as any;
    console.log("getConnectUrl response:", JSON.stringify(data, null, 2));
    const authUrl = data.authUrl;
    if (!authUrl) {
      throw new Error(
        `Zernio returend no authUrl, Full response: ${JSON.stringify(data)}`,
      );
    }
    res.json({ url: authUrl });
  } catch (error: any) {
    res.status(500).json({ message: error.message || "server error" });
  }
};

// Sync connect accounts from Zernio into MongoDB
// GET /api/auth/sync
export const syncAccounts = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const profileId = await getCreateZernioProfile(req.user);
    const result = await zernio.accounts.listAccounts({
      query: { profileId } as any,
    });
    const data = result.data as any;
    const zernioAccounts: any[] =
      data.accounts || (Array.isArray(data) ? data : []);
    const supportedPlatforms = ["twitter", "linkedin", "facebook", "instagram"];
    const syncedAccounts = [];
    for (const zAccount of zernioAccounts) {
      const zid = zAccount._id || zAccount.id;
      if (!zid) {
        console.warn("Skipping account no ID:", zAccount);
        continue;
      }
      const rawPlatform = (
        zAccount.platform ||
        zAccount.type ||
        ""
      ).toLowerCase();
      const normalizedPlatform = supportedPlatforms.find((p) =>
        rawPlatform.includes(p),
      );
      if (!normalizedPlatform) {
        console.log(`Skipping unsupported platform: "${rawPlatform}"`);
        continue;
      }
      const account = await Account.findOneAndUpdate(
        {
          zernioAccountId: zid,
        },
        {
          user: req.user._id,
          platform: normalizedPlatform,
          handle:
            zAccount.username || zAccount.name || zAccount.handle || "Unknown",
          zernioAccountId: zid,
          status: "connected",
          avatarUrl:
            zAccount.avatarUrl ||
            zAccount.picture ||
            zAccount.profile_image_url,
        },
        { upsert: true, returnDocument: "after" },
      );
      syncedAccounts.push(account);
    }
    res.json(syncedAccounts);
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
