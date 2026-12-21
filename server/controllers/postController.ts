import { AuthRequest } from "../middlewares/authMiddleware.js";
import { Response } from "express";
import { GoogleGenAI } from "@google/genai";
import axios from "axios";
import cloudinary from "../config/cloudinary.js";
import { Readable } from "stream";
import { Generation } from "../models/Generation.js";
import { Post } from "../models/Post.js";

const limits = { linkedin: 3000, twitter: 280, facebook: 63206, instagram: 2200 };
type Platform = keyof typeof limits;
// POST /api/posts/generations
export const generatePost = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { prompt, tone, generateImage } = req.body;

    // Validate environment variables
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const pollinationsApiKey = process.env.POLLINATIONS_AI;

    if (!geminiApiKey) {
      res.status(400).json({
        message: "Gemini API key not found.",
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: geminiApiKey,
    });

    // 1. Generate post using Gemini
    const textResponse = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: `
        Generate a ${tone} social media post about: "${prompt}".
        Include relevant hashtags.

        Return JSON with:
        {
          "content": "Social media post",
          "imagePrompt": "Detailed image generation prompt"
        }
      `,
    });

    // 2. Parse Gemini response
    const rawText = textResponse.output_text || "";

    let content = rawText;
    let imagePrompt = prompt;

    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);

      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);

        content = parsed.content || rawText;
        imagePrompt = parsed.imagePrompt || prompt;
      }
    } catch (error) {
      console.error("Gemini JSON parsing error:", error);
    }

    let mediaUrl = "";

    // 3. Generate image using Pollinations
    if (generateImage) {
      if (!pollinationsApiKey) {
        res.status(400).json({
          message: "Pollinations API key not found.",
        });
        return;
      }

      const imageResponse = await axios.get(
        `https://gen.pollinations.ai/image/${encodeURIComponent(imagePrompt)}`,
        {
          params: {
            model: "black-forest-labs/flux.1-schnell",
            width: 1024,
            height: 1024,
            seed: -1,
          },
          headers: {
            Authorization: `Bearer ${pollinationsApiKey}`,
          },
          responseType: "arraybuffer",
          timeout: 180000,
        },
      );

      // 4. Convert image response to Buffer
      const imageBuffer = Buffer.from(imageResponse.data);

      // 5. Upload image to Cloudinary
      const uploadResult = await new Promise<any>((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "social-media-posts",
            resource_type: "image",
            format: "png",
          },
          (error, result) => {
            if (error) return reject(error);
            if (!result) {
              return reject(new Error("Cloudinary upload returned no result"));
            }
            resolve(result);
          },
        );

        Readable.from(imageBuffer).pipe(uploadStream);
      });

      // 6. Get permanent Cloudinary URL
      mediaUrl = uploadResult.secure_url;
    }
    // Save generation in MongoDB
    const generation = await Generation.create({
      user: req.user?._id,
      prompt,
      content,
      mediaUrl,
      mediaType: mediaUrl ? "image" : undefined,
      tone,
    });

    // 7. Return response
    res.status(200).json(generation);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Error generating post",
      error: error?.message || "Unknown server error",
    });
  }
};

export const updateGeneration = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const content = req.body?.content;
  if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) {
    res.status(400).json({ message: "Invalid generation ID" });
    return;
  }
  const file = req.file;
  if (file && !file.mimetype.startsWith("image/")) {
    res.status(400).json({ message: "Please upload an image" });
    return;
  }
  if (!file && (typeof content !== "string" || !content.trim())) {
    res.status(400).json({ message: "Content cannot be empty" });
    return;
  }
  try {
    const generation = await Generation.findOne({ _id: id, user: req.user?._id });
    if (!generation) {
      res.status(404).json({ message: "Generation not found" });
      return;
    }
    if (file) {
      generation.mediaUrl = await new Promise<string>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          {
            folder: "social-media-posts",
            resource_type: "image",
            allowed_formats: ["jpg", "jpeg", "png", "webp", "gif"],
          },
          (error, result) => {
            if (error || !result) return reject(error || new Error("Upload failed"));
            resolve(result.secure_url);
          },
        ).end(file.buffer);
      });
      generation.mediaType = "image";
    } else {
      generation.content = content.trim();
    }
    await generation.save();
    res.json(generation);
  } catch {
    res.status(500).json({ message: "Could not save content" });
  }
};

//Get Generations
//GET /api/get/generations
export const getGenerations = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const generations = await Generation.find({ user: req.user?._id }).sort({
      createdAt: -1,
    });
    res.json(generations);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Error fetching generations",
      error: error?.message || "server error",
    });
  }
};

//Get post
//Get /api/posts
export const getPosts = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const posts = await Post.find({ user: req.user?._id });
    res.json(posts);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Error fetching posts",
      error: error?.message || "server error",
    });
  }
};

//Schedule post
//POST /api/posts
export const schedulePosts = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { content, platforms, scheduledFor, requestId } = req.body;

    const normalizedRequestId =
      typeof requestId === "string" ? requestId.trim() : "";
    // Validate post content
    if (typeof content !== "string" || !content.trim()) {
      res.status(400).json({
        success: false,
        message: "Post content is required",
      });
      return;
    }

    // Validate scheduled date
    const scheduledDate = new Date(scheduledFor);

    if (!scheduledFor || Number.isNaN(scheduledDate.getTime())) {
      res.status(400).json({
        success: false,
        message: "Please provide a valid scheduled date",
      });
      return;
    }

    if (scheduledDate <= new Date()) {
      res.status(400).json({
        success: false,
        message: "Scheduled date must be in the future",
      });
      return;
    }
    if (normalizedRequestId) {
      const existingPost = await Post.findOne({
        user: req.user._id,
        requestId: normalizedRequestId,
      });

      if (existingPost) {
        res.status(200).json(existingPost);
        return;
      }
    }

    // parse platforms if it comes as a stringified array from formData
    const isPlatform = (value: unknown): value is Platform => typeof value === "string" && Object.prototype.hasOwnProperty.call(limits, value);
    // Parse platforms from the request
    let rawPlatforms: unknown[] = [];

    if (Array.isArray(platforms)) {
      rawPlatforms = platforms;
    } else if (typeof platforms === "string") {
      try {
        const parsed: unknown = JSON.parse(platforms);

        rawPlatforms = Array.isArray(parsed) ? parsed : platforms.split(",");
      } catch {
        rawPlatforms = platforms.split(",");
      }
    }

    // Trim platform names without assuming they are strings
    const normalizedPlatforms = rawPlatforms.map((platform) =>
      typeof platform === "string" ? platform.trim() : platform,
    );

    // Validate platform names
    const invalidPlatforms = normalizedPlatforms.filter(
      (platform) => !isPlatform(platform),
    );

    if (invalidPlatforms.length > 0) {
      res.status(400).json({
        success: false,
        message: `Invalid platforms: ${invalidPlatforms.join(", ")}`,
      });
      return;
    }

    // Only valid platform names are assigned here
    const parsedPlatforms: Platform[] = normalizedPlatforms.filter(isPlatform);
    if (req.file?.mimetype.startsWith("video/") || req.body.mediaType === "video") {
      res.status(400).json({ message: "Only image attachments are supported" });
      return;
    }
    for (const platform of parsedPlatforms) {
      if (content.length > limits[platform]) {
        res.status(400).json({ message: platform + " limit is " + limits[platform] + " characters" });
        return;
      }
    }
    if (parsedPlatforms.includes("instagram") && !req.file && !req.body.mediaUrl) {
      res.status(400).json({ message: "Instagram requires an image" });
      return;
    }
    if (parsedPlatforms.length === 0) {
      res.status(400).json({
        success: false,
        message: "Select at least one valid platform",
      });
      return;
    }

    let mediaUrl: string | undefined = req.body.mediaUrl;
    let mediaType: "image" | "video" | undefined = req.body.mediaType;
    if (req.file) {
      const result = await new Promise<any>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { resource_type: "auto", folder: "social-scheduler" },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          },
        );
        stream.end(req.file!.buffer);
      });
      mediaUrl = result.secure_url;
      mediaType = result.resource_type === "video" ? "video" : "image";
    }
    let post;

    try {
      post = await Post.create({
        user: req.user._id,
        content,
        platforms: parsedPlatforms,
        mediaUrl,
        mediaType,
        scheduledFor,
        status: "scheduled",
        requestId: normalizedRequestId || undefined,
      });
    } catch (error: any) {
      // Handle two simultaneous requests with the same request ID
      if (error?.code === 11000 && normalizedRequestId) {
        const existingPost = await Post.findOne({
          user: req.user._id,
          requestId: normalizedRequestId,
        });

        if (existingPost) {
          res.status(200).json(existingPost);
          return;
        }
      }

      throw error;
    }

    res.status(200).json(post);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: "Error scheduling post",
      error: error?.message || "server error",
    });
  }
};
