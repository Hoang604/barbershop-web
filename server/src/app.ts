import cors from "cors";
import express, {
  Router,
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { errorHandler, notFoundHandler } from "./errors/app-error.js";
import { authRouter } from "./modules/auth/auth.routes.js";

export type AppOptions = {
  // Omitted when running only core/auth routes; BE-1 and BE-2 attach domain routers here
  mountExtraRoutes?: (apiV1Router: Router) => void;
};

function requestLogger(req: Request, _res: Response, next: NextFunction): void {
  if (process.env["NODE_ENV"] !== "test") {
    console.log(`${req.method} ${req.path}`);
  }
  next();
}

export function createApp(options?: AppOptions): Express {
  const app: Express = express();

  app.use(requestLogger);
  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  const apiV1Router = Router();

  apiV1Router.get("/health", async (_req: Request, res: Response) => {
    await pool.query("SELECT 1");
    res.status(200).json({ data: { status: "ok" } });
  });

  apiV1Router.use("/auth", authRouter);

  if (options?.mountExtraRoutes !== undefined) {
    options.mountExtraRoutes(apiV1Router);
  }

  app.use("/api/v1", apiV1Router);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
