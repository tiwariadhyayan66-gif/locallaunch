import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { adminRouter } from "./features/admin";
import { businessRouter, mediaRouter, storefrontRouter } from "./features/business";
import { contentRouter } from "./features/content";
import { dashboardRouter } from "./features/dashboard";
import { leadsRouter } from "./features/leads";
import { promoRouter } from "./features/promo";
import { workflowsRouter } from "./features/workflows";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  business: businessRouter,
  media: mediaRouter,
  storefront: storefrontRouter,
  content: contentRouter,
  leads: leadsRouter,
  workflows: workflowsRouter,
  promo: promoRouter,
  dashboard: dashboardRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
