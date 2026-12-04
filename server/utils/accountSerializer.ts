export const serializeAccount = (account: any) => ({
  _id: account._id,
  platform: account.platform,
  handle: account.handle,
  status: account.status,
  avatarUrl: account.avatarUrl,
  createdAt: account.createdAt,
  updatedAt: account.updatedAt,
});