import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { ah } from "../lib/asyncHandler";
import {
  createFeatureRequest,
  getProductReviewForUser,
  listFeatureRequestsWithVotes,
  setFeatureRequestVote,
  upsertProductReview,
} from "../services/db/feedback";

export const feedbackRouter = Router();
feedbackRouter.use(requireAuth);

const FeatureRequestSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(5000).nullish(),
});

const ReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(5000).nullish(),
});

const VoteSchema = z.object({
  vote: z.enum(["up", "down"]).nullable(),
});

feedbackRouter.get(
  "/feature-requests",
  ah(async (req, res) => {
    const feature_requests = await listFeatureRequestsWithVotes(req.user!.id);
    res.json({ feature_requests });
  }),
);

feedbackRouter.post(
  "/feature-requests",
  ah(async (req, res) => {
    const parsed = FeatureRequestSchema.parse(req.body ?? {});
    const feature_request = await createFeatureRequest(req.user!.id, {
      title: parsed.title,
      description: parsed.description ?? null,
    });
    res.status(201).json({ feature_request });
  }),
);

feedbackRouter.post(
  "/feature-requests/:id/vote",
  ah(async (req, res) => {
    const parsed = VoteSchema.parse(req.body ?? {});
    const user_vote = await setFeatureRequestVote(
      req.user!.id,
      String(req.params.id),
      parsed.vote,
    );
    const feature_requests = await listFeatureRequestsWithVotes(req.user!.id);
    const feature_request = feature_requests.find(
      (row) => row.id === String(req.params.id),
    );
    res.json({ user_vote, feature_request: feature_request ?? null });
  }),
);

feedbackRouter.get(
  "/reviews/me",
  ah(async (req, res) => {
    const review = await getProductReviewForUser(req.user!.id);
    res.json({ review });
  }),
);

feedbackRouter.post(
  "/reviews",
  ah(async (req, res) => {
    const parsed = ReviewSchema.parse(req.body ?? {});
    const review = await upsertProductReview(req.user!.id, {
      rating: parsed.rating,
      comment: parsed.comment ?? null,
    });
    res.json({ review });
  }),
);
