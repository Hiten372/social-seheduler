import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import {
  generatePost,
  getGenerations,
  getPosts,
  schedulePosts,
  updateGeneration,
} from "../controllers/postController.js";
import { upload } from "../config/multer.js";

const postRouter = express.Router();

postRouter.get("/", protect, getPosts);
postRouter.get("/generations", protect, getGenerations);
postRouter.patch("/generations/:id", protect, upload.single("media"), updateGeneration);
postRouter.post("/", protect, upload.single("media"), schedulePosts);
postRouter.post("/generations", protect, generatePost);

export default postRouter;
