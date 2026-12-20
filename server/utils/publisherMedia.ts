export const options = { timeout: 20000, maxRedirects: 0 };
export function imageUrl(value: string, transformation = "") {
  const url = new URL(value);
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const prefix = "/" + cloud + "/image/upload/";
  if (
    !cloud ||
    url.origin !== "https://res.cloudinary.com" ||
    url.username ||
    url.password ||
    !url.pathname.startsWith(prefix)
  )
    throw new Error("Use a Cloudinary image uploaded in this app");
  if (transformation) url.pathname = url.pathname.replace(prefix, prefix + transformation + "/");
  return url.href;
}
