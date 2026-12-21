import { disconnectZernio, respondZernioError } from "../services/zernio.js";
import { Response } from "express";
import { AuthRequest } from "../middlewares/authMiddleware.js";
import { Account, activeProviders } from "../models/Accounts.js";
import { serializeAccount } from "../utils/accountSerializer.js";

//Get all accounts
//GET /api/accounts
export const getAccounts = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const accounts = await Account.find({
      user: req.user._id, $or: activeProviders,
    });

    res.json(accounts.map(serializeAccount));
  } catch (error: any) {
    res.status(500).json({
      message: error?.message || "Server error",
    });
  }
};
//Disconnect account
//DELETE  /api/accounts/:id
export const dissconnectAccount = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const account = await Account.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!account) {
      res.status(404).json({ message: "Account not found" });
      return;
    }
    if (account.zernioAccountId && account.platform === "instagram") {
      try {
        await disconnectZernio(account.zernioAccountId, String(account._id));
      } catch (error) {
        respondZernioError(res, error, "Could not disconnect from Zernio.");
        return;
      }
    }
    await account.deleteOne();
    res.json({ message: "Account disconnect successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error?.message || "Server error" });
  }
};
