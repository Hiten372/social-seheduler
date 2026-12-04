import { Response } from "express";
import zernio from "../config/zernio.js";
import { User } from "../models/User.js";
import { Account } from "../models/Accounts.js";
import { AuthRequest } from "../middlewares/authMiddleware.js";
import { serializeAccount } from "../utils/accountSerializer.js";

// HElper to ensure user has a Zernioa Profile.

export const getCreateZernioProfile = async (user: any): Promise<string> => {
  if (!user?._id) {
    throw new Error("Authenticated user is missing");
  }

  // Fetch this specific user's saved Zernio profile
  const dbUser = await User.findById(user._id).select(
    "zernioProfileId name email",
  );

  if (!dbUser) {
    throw new Error("Authenticated user was not found");
  }

  // Reuse the user's existing profile
  if (dbUser.zernioProfileId) {
    return dbUser.zernioProfileId;
  }

  // Create a separate profile for this user
  const createResult = await zernio.profiles.createProfile({
    body: {
      name: `${dbUser.name || dbUser.email}'s workspace`,
    } as any,
  });

  const data = createResult.data as any;
  const created = data?.profile || data;
  const profileId = created?._id || created?.id;

  if (!profileId || typeof profileId !== "string") {
    throw new Error("Zernio created no profile ID");
  }

  // Save profile ID in MongoDB
  dbUser.zernioProfileId = profileId;
  await dbUser.save();

  return profileId;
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

      const existingAccount = await Account.findOne({
        zernioAccountId: zid,
      });

      // Never allow one user to take ownership of another user's account
      if (
        existingAccount &&
        existingAccount.user.toString() !== req.user._id.toString()
      ) {
        console.warn(
          `Skipping Zernio account ${zid}: already linked to another user`,
        );
        continue;
      }

      const account = await Account.findOneAndUpdate(
        {
          user: req.user._id,
          zernioAccountId: zid,
        },
        {
          $set: {
            platform: normalizedPlatform,
            handle:
              zAccount.username ||
              zAccount.name ||
              zAccount.handle ||
              "Unknown",
            status: "connected",
            avatarUrl:
              zAccount.avatarUrl ||
              zAccount.picture ||
              zAccount.profile_image_url,
          },
          $setOnInsert: {
            user: req.user._id,
            zernioAccountId: zid,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
        },
      );

      if (account) syncedAccounts.push(account);
    }
    res.json(syncedAccounts.map(serializeAccount));
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
