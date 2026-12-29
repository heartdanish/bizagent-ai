import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { Organization, User } from '../models';
import { signToken, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../middleware/error';
import { badRequest, conflict, unauthorized } from '../utils/errors';
import { seedDemoIntoOrg } from '../services/seed';
import { env } from '../config/env';

export const authRouter = Router();
const registerSchema = z.object({ name: z.string().min(2), email: z.string().email(),
  password: z.string().min(8), organizationName: z.string().min(2) });
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

async function authPayload(user: any, org: any) {
  const authUser = { id: String(user._id), name: user.name, email: user.email, role: user.role,
    organizationId: String(user.organizationId) };
  return { token: signToken(authUser),
    user: authUser, organization: { id: String(org._id), name: org.name } };
}
authRouter.post('/register', validateBody(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, password, organizationName } = req.body;
  if (await User.findOne({ email: email.toLowerCase() }).lean()) throw conflict('Email already registered');
  const org = await Organization.create({ name: organizationName });
  const user = await User.create({ organizationId: org._id, name, email: email.toLowerCase(),
    passwordHash: await bcrypt.hash(password, 12), role: 'business_owner' });
  res.status(201).json(await authPayload(user, org));
}));
authRouter.post('/login', validateBody(loginSchema), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw unauthorized('Invalid email or password');
  const org = await Organization.findById(user.organizationId);
  if (!org) throw unauthorized('Organization not found');
  res.json(await authPayload(user, org));
}));
authRouter.post('/demo', asyncHandler(async (_req, res) => {
  // One-click demo: internal random password, hashed, NEVER printed/returned/logged.
  let org = await Organization.findOne({ isDemo: true });
  if (!org) org = await Organization.create({ name: 'BizAgent Demo Store', isDemo: true, industry: 'Retail (demo)' });
  let user = await User.findOne({ organizationId: org._id, email: 'demo@bizagent.local' });
  if (!user) {
    const internalPassword = crypto.randomBytes(32).toString('hex');
    user = await User.create({ organizationId: org._id, name: 'Demo Owner', email: 'demo@bizagent.local',
      passwordHash: await bcrypt.hash(internalPassword, 12), role: 'business_owner' });
  }
  await seedDemoIntoOrg(String(org._id));
  res.json(await authPayload(user, org));
}));
authRouter.post('/forgot-password', validateBody(z.object({ email: z.string().email() })), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
    user.resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();
    if (env.smtp.host) {
      // SMTP configured: deliver via nodemailer if installed by the operator; otherwise the
      // generic response below still applies. Token itself is never logged or returned here.
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const nodemailer = require('nodemailer');
        const transport = nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port,
          auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined });
        await transport.sendMail({ from: env.smtp.from || env.smtp.user, to: user.email,
          subject: 'BizAgent AI password reset', text: `Use this token within 1 hour to reset your password: ${token}` });
      } catch { /* generic response regardless */ }
    }
  }
  res.json({ message: 'If that email is registered, password-reset instructions have been sent.' });
}));
authRouter.post('/reset-password', validateBody(z.object({ token: z.string().min(10), password: z.string().min(8) })),
  asyncHandler(async (req, res) => {
    const hash = crypto.createHash('sha256').update(req.body.token).digest('hex');
    const user = await User.findOne({ resetTokenHash: hash, resetTokenExpires: { $gt: new Date() } }).select('+resetTokenHash');
    if (!user) throw badRequest('Invalid or expired reset token');
    user.passwordHash = await bcrypt.hash(req.body.password, 12);
    user.resetTokenHash = null; user.resetTokenExpires = null;
    await user.save();
    res.json({ message: 'Password updated. Please sign in.' });
  }));
authRouter.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.user!.organizationId).lean();
  res.json({ user: req.user, organization: org ? { id: String(org._id), name: org.name } : null });
}));
authRouter.post('/logout', requireAuth, (_req, res) => res.json({ message: 'Logged out' }));
