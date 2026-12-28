import type { PublicUser } from "./domain.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      authUser?: PublicUser;
    }
  }
}
