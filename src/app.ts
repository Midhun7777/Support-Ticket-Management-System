import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import type { Repository } from './repositories/Repository';
import { EventBus } from './events/EventBus';
import { registerEventListeners } from './events/registerListeners';
import { AuthService } from './services/AuthService';
import { TicketService } from './services/TicketService';
import { CommentService } from './services/CommentService';
import { NotificationService } from './services/NotificationService';
import { ActivityService } from './services/ActivityService';
import { authRoutes } from './routes/auth.routes';
import { ticketRoutes } from './routes/tickets.routes';
import { adminRoutes } from './routes/admin.routes';
import { notificationRoutes } from './routes/notifications.routes';
import { healthRoutes } from './routes/health.routes';

export interface AppDeps {
  repo: Repository;
  /** Provide an isolated event bus (e.g. for tests). Defaults to a new one. */
  events?: EventBus;
}

/** Build the Express application. */
export function createApp(deps: AppDeps): Express {
  const { repo } = deps;
  const events = deps.events ?? new EventBus();

  // Wire event-driven workflow (activity log + notifications).
  registerEventListeners(events, repo);

  const authService = new AuthService(repo);
  const ticketService = new TicketService(repo, events);
  const commentService = new CommentService(repo, events);
  const notificationService = new NotificationService(repo);
  const activityService = new ActivityService(repo);

  const app = express();

  // Trust the first proxy hop (Vercel, Render, Railway, nginx, etc.)
  // Required for express-rate-limit to read X-Forwarded-For correctly.
  app.set('trust proxy', 1);

  // Security headers.
  app.use(helmet());

  // CORS.
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin,
      credentials: true,
    }),
  );

  // Body parsing with a sane limit.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Global rate limiting.
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: config.isProduction ? 300 : 1000,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' } },
    }),
  );

  // Stricter limiting on auth endpoints.
  const authLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 50,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many auth attempts' } },
  });

  // API root info.
  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: 'Support Ticket Management System',
        version: '1.0.0',
        docs: '/docs',
        health: '/api/health',
      },
    });
  });

  // Routes.
  app.use('/api/health', healthRoutes(repo));
  app.use('/api/auth', authLimiter, authRoutes(authService));
  app.use('/api/tickets', ticketRoutes(ticketService, commentService));
  app.use('/api/admin', adminRoutes(ticketService, activityService));
  app.use('/api/notifications', notificationRoutes(notificationService));

  // 404 + error handling (must be last).
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
