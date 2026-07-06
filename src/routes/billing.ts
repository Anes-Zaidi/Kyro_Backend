import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import {
  billingCheckoutHandler,
  billingCreditsHandler,
  billingPortalHandler,
  billingStatusHandler,
} from "./billing-handlers";

export const billingRouter = Router();
billingRouter.use(requireAuth);

billingRouter.post("/checkout", billingCheckoutHandler);
billingRouter.post("/portal", billingPortalHandler);
billingRouter.get("/status", billingStatusHandler);
billingRouter.get("/credits", billingCreditsHandler);
