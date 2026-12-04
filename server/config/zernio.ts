import { Zernio } from "@zernio/node";

const apiKey = process.env.ZERNIO_API_KEY;

if (!apiKey) {
  throw new Error("ZERNIO_API_KEY is missing from environment variables");
}

const zernio = new Zernio({
  apiKey,
  baseURL: "https://zernio.com/api",
});

export default zernio;
