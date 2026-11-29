import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { requireAuth } from '../auth/middleware';
import { validate } from '../validation/validate';
import { loginSchema, registerSchema } from '../validation/schemas';
import type { AuthService } from '../services/AuthService';

export function authRoutes(authService: AuthService): Router {
  const router = Router();

  router.post(
    '/register',
    validate(registerSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.register(req.body);
      res.status(201).json({ success: true, data: result });
    }),
  );

  router.post(
    '/login',
    validate(loginSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.login(req.body);
      res.status(200).json({ success: true, data: result });
    }),
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await authService.getPublicUserById(req.user!.id);
      res.status(200).json({ success: true, data: user });
    }),
  );

  return router;
}
