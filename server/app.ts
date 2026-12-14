import express from 'express';
import fs from 'fs';
import path from 'path';
import { adminRouter } from './routes/adminRoutes.ts';
import { authRouter } from './routes/authRoutes.ts';
import { calendarRouter } from './routes/calendarRoutes.ts';
import { candidateRouter } from './routes/candidateRoutes.ts';
import { clientRouter } from './routes/clientRoutes.ts';
import { evaluatorRouter } from './routes/evaluatorRoutes.ts';
import { interviewRouter } from './routes/interviewRoutes.ts';
import { matchingRouter } from './routes/matchingRoutes.ts';
import { transcriptRouter } from './routes/transcriptRoutes.ts';
import { feedbackRouter } from './routes/feedbackRoutes.ts';
import { reportRouter } from './routes/reportRoutes.ts';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Technical Evaluator Management API', timestamp: new Date().toISOString() });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/evaluators', evaluatorRouter);
  app.use('/api/v1/candidates', candidateRouter);
  app.use('/api/v1/matching', matchingRouter);
  app.use('/api/v1/interviews', interviewRouter);
  app.use('/api/v1/calendar', calendarRouter);
  app.use('/api/v1/transcripts', transcriptRouter);
  app.use('/api/v1/feedback', feedbackRouter);
  app.use('/api/v1/reports', reportRouter);
  app.use('/api/v1/clients', clientRouter);
  app.use('/api/v1/admin', adminRouter);

  // Serve built Vite SPA in production when dist exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}
