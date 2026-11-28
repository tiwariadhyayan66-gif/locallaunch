import { TRPCError } from "@trpc/server";
import type { Business, User } from "../../drizzle/schema";
import * as businessRepo from "../repos/business";

export type OwnerContext = { user: User; business: Business };

/** Resolve the signed-in owner's business or fail with a clear error. */
export async function requireBusiness(user: User): Promise<Business> {
  const business = await businessRepo.getBusinessByOwner(user.id);
  if (!business) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Set up your business profile first.",
    });
  }
  return business;
}

export async function ownerScope(user: User): Promise<OwnerContext> {
  return { user, business: await requireBusiness(user) };
}
