import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { requireOwnerOrAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { asyncHandler } from '../middleware/error';
import { badRequest, conflict, notFound } from '../utils/errors';
import { User, Organization, AuditLog } from '../models';

const serializeUser = (u: any) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, createdAt: u.createdAt });
export const teamRouter = Router();
teamRouter.use(requireAuth);
teamRouter.get('/', asyncHandler(async (req, res) => {
  const users = await User.find({ organizationId: req.user!.organizationId }).lean();
  res.json({ team: users.map(serializeUser) });
}));
teamRouter.post('/', requireOwnerOrAdmin, validateBody(z.object({
  name: z.string().min(2), email: z.string().email(),
  role: z.enum(['super_admin', 'business_owner', 'business_analyst', 'viewer']),
  password: z.string().min(8).optional() })),
  asyncHandler(async (req, res) => {
    if (await User.findOne({ email: req.body.email.toLowerCase() }).lean()) throw conflict('Email already registered');
    // No password supplied: server generates an internal random password + one-time invite
    // token (hashed at rest). Neither is ever returned in the plain team list.
    const password = req.body.password || crypto.randomBytes(24).toString('hex');
    const inviteToken = req.body.password ? null : crypto.randomBytes(32).toString('hex');
    const user = await User.create({ organizationId: req.user!.organizationId, name: req.body.name,
      email: req.body.email.toLowerCase(), role: req.body.role,
      passwordHash: await bcrypt.hash(password, 12),
      inviteTokenHash: inviteToken ? crypto.createHash('sha256').update(inviteToken).digest('hex') : null });
    res.status(201).json({ user: serializeUser(user),
      ...(inviteToken ? { inviteToken, note: 'One-time invite token — share securely; it is not stored in plain text.' } : {}) });
  }));
teamRouter.patch('/:id', requireOwnerOrAdmin,
  validateBody(z.object({ role: z.enum(['super_admin', 'business_owner', 'business_analyst', 'viewer']) })),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user!.id && req.body.role !== req.user!.role) throw badRequest('You cannot change your own role');
    const user = await User.findOneAndUpdate({ _id: req.params.id, organizationId: req.user!.organizationId },
      { role: req.body.role }, { new: true }).lean();
    if (!user) throw notFound('Team member not found');
    res.json({ user: serializeUser(user) });
  }));
teamRouter.delete('/:id', requireOwnerOrAdmin, asyncHandler(async (req, res) => {
  if (req.params.id === req.user!.id) throw badRequest('You cannot remove yourself');
  const user = await User.findOneAndDelete({ _id: req.params.id, organizationId: req.user!.organizationId }).lean();
  if (!user) throw notFound('Team member not found');
  res.json({ message: 'Team member removed' });
}));

export const settingsRouter = Router();
settingsRouter.use(requireAuth);
settingsRouter.get('/', asyncHandler(async (req, res) => {
  const org = await Organization.findById(req.user!.organizationId).lean();
  if (!org) throw notFound('Organization not found');
  res.json({ settings: { organizationId: String(org._id), organizationName: org.name, industry: org.industry,
    currency: org.currency, ai: org.ai, alertThresholds: org.alertThresholds, isDemo: org.isDemo } });
}));
settingsRouter.put('/', requireOwnerOrAdmin, validateBody(z.object({
  organizationName: z.string().min(2).optional(), industry: z.string().optional(),
  currency: z.string().min(3).max(3).optional(),
  ai: z.object({ provider: z.string(), model: z.string() }).optional() })),
  asyncHandler(async (req, res) => {
    const update: any = {};
    if (req.body.organizationName) update.name = req.body.organizationName;
    if (req.body.industry !== undefined) update.industry = req.body.industry;
    if (req.body.currency) update.currency = req.body.currency;
    if (req.body.ai) update.ai = req.body.ai;
    const org = await Organization.findByIdAndUpdate(req.user!.organizationId, update, { new: true }).lean();
    res.json({ settings: { organizationId: String(org!._id), organizationName: org!.name,
      industry: org!.industry, currency: org!.currency, ai: org!.ai } });
  }));

export const auditRouter = Router();
auditRouter.use(requireAuth, requireOwnerOrAdmin);
auditRouter.get('/', asyncHandler(async (req, res) => {
  const rows = await AuditLog.find({ organizationId: req.user!.organizationId }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ auditLogs: rows.map((r: any) => ({ id: String(r._id), userId: r.userId ? String(r.userId) : null,
    action: r.action, method: r.method, path: r.path, statusCode: r.statusCode, createdAt: r.createdAt })) });
}));
