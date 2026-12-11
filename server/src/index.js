import express from 'express';
import cors from 'cors';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadUser, HttpError } from './auth.js';
import { seedIfEmpty, seedVitalsIfEmpty } from './seed.js';
import { startScheduler } from './scheduler.js';
import { aiStatus } from './ai.js';
import { twilioEnabled } from './notify.js';
import publicRoutes from './routes/public.js';
import patientRoutes from './routes/patient.js';
import clinicRoutes from './routes/clinic.js';
import adminRoutes from './routes/admin.js';
import consultRoutes from './routes/consult.js';
import { consultStatus } from './consult.js';

const PORT = Number(process.env.PORT || 4000);
const here = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
const jsonSmall = express.json({ limit: '200kb' });
const jsonPhoto = express.json({ limit: '1.5mb' }); // AI doctor face check sends one small photo
app.use((req, res, next) => (req.path === '/api/consult/face' ? jsonPhoto : jsonSmall)(req, res, next));
app.use(loadUser);

app.use('/api', publicRoutes);
app.use('/api', patientRoutes);
app.use('/api/clinic', clinicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/consult', consultRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route.' }));

// Serve the built website (web/dist) from the same port when it exists.
const webDist = path.resolve(here, '..', '..', 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(webDist, 'index.html')));
}

// Express 5 forwards async errors here.
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side.' });
});

if (seedIfEmpty()) console.log('Seeded demo data (clinics, articles, demo accounts).');
if (seedVitalsIfEmpty()) console.log('Seeded demo vitals (BP, sugar, weight) for the demo patient.');
startScheduler();

app.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  const ai = aiStatus();
  console.log(`\nArogyaMitra API running`);
  console.log(`  Local:   http://localhost:${PORT}/api/health`);
  for (const ip of ips) console.log(`  Network: http://${ip}:${PORT}   <- use this in the Android app`);
  console.log(`  AI routing: ${ai.engine === 'claude' ? `Claude (${ai.model})` : 'local rules (set ANTHROPIC_API_KEY to enable Claude)'}`);
  console.log(`  AI doctor: ${consultStatus().ai ? `Groq (talking consultation + face check), ${consultStatus().face === 'simli' ? 'photo-real Simli face' : '3D face'}` : 'rule-based only (set GROQ_API_KEY for full consultation)'}`);
  console.log(`  SMS/WhatsApp: ${twilioEnabled.sms || twilioEnabled.whatsapp ? 'Twilio' : 'local outbox (no Twilio keys)'}`);
  if (fs.existsSync(webDist)) console.log(`  Website: http://localhost:${PORT}/`);
  console.log('');
});
