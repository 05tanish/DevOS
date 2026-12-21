import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { env } from './config/env';
import { configureCloudinary } from './config/cloudinary';
import { globalLimiter } from './middleware/rateLimit.middleware';
import { errorHandler } from './middleware/error.middleware';
import { authenticate } from './middleware/auth.middleware';
import prisma from './config/database';
import {
  csrfOriginGuard,
  isAllowedCorsOrigin,
  requestCorrelation,
} from './middleware/security.middleware';

// Configure Cloudinary on startup
configureCloudinary();

// Import Route Handlers
import authRouter from './modules/auth/auth.routes';
import profileRouter from './modules/profile/profile.routes';
import dsaRouter from './modules/dsa/dsa.routes';
import notesRouter from './modules/notes/notes.routes';
import plannerRouter from './modules/planner/planner.routes';
import jobsRouter from './modules/jobs/jobs.routes';
import resourcesRouter from './modules/resources/resources.routes';
import booksRouter from './modules/books/books.routes';
import githubRouter from './modules/github/github.routes';
import analyticsRouter from './modules/analytics/analytics.routes';
import remindersRouter from './modules/reminders/reminders.routes';
import dashboardRouter from './modules/dashboard/dashboard.routes';
import usersRouter from './modules/users/users.routes';
import projectsRouter from './modules/projects/projects.routes';
import hackathonsRouter from './modules/hackathons/hackathons.routes';
import prioritiesRouter from './modules/priorities/priorities.routes';
import dsaConceptsRouter from './modules/dsa-concepts/dsa-concepts.routes';
import aiRouter from './modules/ai/ai.routes';
import contactsRouter from './modules/contacts/contacts.routes';
import placementRouter from './modules/placement/placement.routes';
import captureRouter from './modules/capture/capture.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import assistantRouter from './modules/assistant/assistant.routes';
import lifeRouter from './modules/life/life.routes';
import autofillRouter from './modules/autofill/autofill.routes';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(requestCorrelation);

// Security and utility middleware
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts:
      env.NODE_ENV === 'production'
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedCorsOrigin(origin)) {
        return callback(null, origin || true);
      }
      return callback(new Error('Not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cookie', 'X-Extension-Token', 'X-Request-Id'],
  })
);
// Targeted higher body limit only for Chrome Extension job screenshot base64 imports
app.use('/api/jobs/import', express.json({ limit: '15mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(csrfOriginGuard);

// Serve legacy uploaded files with authentication and strict active-content blocking
const uploadsPath = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
app.use(
  '/uploads',
  authenticate,
  async (req, res, next) => {
    const ext = path.extname(req.path).toLowerCase();
    if (['.html', '.htm', '.svg', '.js', '.mjs', '.xml'].includes(ext)) {
      return res.status(403).json({ success: false, message: 'Forbidden file type' });
    }
    const localPath = `/uploads${req.path}`;
    if (localPath.includes('..') || localPath.includes('\\')) {
      return res.status(404).json({ success: false, message: 'File not found.' });
    }
    try {
      const userId = req.user!.userId;
      const [profile, resume, job, book, resource, placementNote, learningEntry] = await Promise.all([
        prisma.profile.findFirst({ where: { userId, OR: [{ avatarUrl: { contains: localPath } }, { logoUrl: { contains: localPath } }] }, select: { id: true } }),
        prisma.resume.findFirst({ where: { userId, fileUrl: { contains: localPath } }, select: { id: true } }),
        prisma.job.findFirst({ where: { userId, OR: [{ resumePath: { contains: localPath } }, { screenshotUrl: { contains: localPath } }] }, select: { id: true } }),
        prisma.book.findFirst({ where: { userId, OR: [{ fileUrl: { contains: localPath } }, { coverUrl: { contains: localPath } }] }, select: { id: true } }),
        prisma.resource.findFirst({ where: { userId, fileUrl: { contains: localPath } }, select: { id: true } }),
        prisma.placementNote.findFirst({ where: { userId, fileUrl: { contains: localPath } }, select: { id: true } }),
        prisma.learningEntry.findFirst({ where: { userId, fileUrl: { contains: localPath } }, select: { id: true } }),
      ]);
      if (![profile, resume, job, book, resource, placementNote, learningEntry].some(Boolean)) {
        return res.status(404).json({ success: false, message: 'File not found.' });
      }
    } catch (error) {
      return next(error);
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return next();
  },
  express.static(uploadsPath, { dotfiles: 'deny', index: false })
);

// Apply global rate limiter
app.use(globalLimiter);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.get('/health/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Mount Routes
app.use('/api/auth', authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/dsa', dsaRouter);
app.use('/api/notes', notesRouter);
app.use('/api/planner', plannerRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/resources', resourcesRouter);
app.use('/api/books', booksRouter);
app.use('/api/github', githubRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/reminders', remindersRouter);
app.use('/api/users', usersRouter);
// V2 Routes
app.use('/api/projects', projectsRouter);
app.use('/api/hackathons', hackathonsRouter);
app.use('/api/priorities', prioritiesRouter);
app.use('/api/dsa-concepts', dsaConceptsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/placement', placementRouter);
app.use('/api/capture', captureRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/assistant', assistantRouter);
app.use('/api/life', lifeRouter);
app.use('/api/autofill', autofillRouter);

// Global Error Handler
app.use(errorHandler);

export default app;
