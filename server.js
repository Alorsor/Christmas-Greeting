import express from 'express';
import session from 'express-session';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || 'replace-this-session-secret-before-publishing';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'greetings.json');
const CHRISTMAS_MESSAGE = 'May the magic of Christmas fill your home with happiness, your heart with love, and your days with laughter. May every moment bring a reason to smile, and may the New Year shine with hope and beautiful blessings.';

await fs.mkdir(DATA_DIR, { recursive: true });
await fs.mkdir(UPLOAD_DIR, { recursive: true });
try { await fs.access(DB_FILE); } catch { await fs.writeFile(DB_FILE, '[]', 'utf8'); }

app.set('trust proxy', 1);
app.use(express.json({ limit: '3mb' }));
app.use(session({
  name: 'evergreen_admin',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));

async function readGreetings() {
  try { return JSON.parse(await fs.readFile(DB_FILE, 'utf8')); }
  catch (error) { console.error('Could not read greetings.json:', error); return []; }
}
async function writeGreetings(rows) {
  const temp = DB_FILE + '.tmp';
  await fs.writeFile(temp, JSON.stringify(rows, null, 2), 'utf8');
  await fs.rename(temp, DB_FILE);
}
function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) return next();
  return res.status(401).json({ error: 'Please log in as administrator.' });
}
function makeId() { return randomUUID().replaceAll('-', ''); }
function safePhotoName(id) { return `${id}.jpg`; }

app.get('/api/health', (_req, res) => res.json({ ok: true, adminPasswordConfigured: Boolean(ADMIN_PASSWORD) }));

app.post('/api/greetings', async (req, res) => {
  try {
    const sender = String(req.body?.sender || '').trim().slice(0, 45);
    const recipient = String(req.body?.recipient || '').trim().slice(0, 45);
    const photoData = String(req.body?.photoData || '');
    if (!sender || !recipient) return res.status(400).json({ error: 'Please enter both names.' });
    if (photoData && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photoData)) {
      return res.status(400).json({ error: 'The uploaded picture is not in the expected format. Please choose the picture again.' });
    }
    const id = makeId();
    let photo = '';
    if (photoData) {
      const base64 = photoData.split(',')[1];
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length > 2 * 1024 * 1024) return res.status(413).json({ error: 'The picture is too large. Please choose a smaller picture.' });
      const filename = safePhotoName(id);
      await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer);
      photo = `/uploads/${filename}`;
    }
    const rows = await readGreetings();
    rows.unshift({ id, sender, recipient, photo, message: CHRISTMAS_MESSAGE, createdAt: new Date().toISOString() });
    await writeGreetings(rows);
    const shareUrl = `${req.protocol}://${req.get('host')}/g/${id}`;
    return res.status(201).json({ success: true, id, shareUrl });
  } catch (error) {
    console.error('Create greeting failed:', error);
    return res.status(500).json({ error: 'Could not save this greeting. Please try again.' });
  }
});

app.get('/api/greetings/:id', async (req, res) => {
  const rows = await readGreetings();
  const row = rows.find(item => item.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Greeting not found.' });
  return res.json(row);
});

app.post('/api/admin/login', (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(500).json({ error: 'Admin password is not configured. Add ADMIN_PASSWORD to your .env file and restart the website.' });
  const password = String(req.body?.password || '');
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Incorrect admin password.' });
  req.session.isAdmin = true;
  return req.session.save(error => error ? res.status(500).json({ error: 'Could not start admin session. Please try again.' }) : res.json({ success: true }));
});
app.get('/api/admin/session', (req, res) => req.session?.isAdmin ? res.json({ authenticated: true }) : res.status(401).json({ error: 'Please log in as administrator.' }));
app.post('/api/admin/logout', (req, res) => req.session.destroy(() => { res.clearCookie('evergreen_admin'); res.json({ success: true }); }));

app.get('/api/admin/greetings', requireAdmin, async (_req, res) => {
  const records = await readGreetings();
  const unique = key => new Set(records.map(row => String(row[key] || '').trim().toLowerCase()).filter(Boolean)).size;
  return res.json({
    records,
    totalGreetings: records.length,
    totalPictures: records.filter(row => row.photo).length,
    totalSenders: unique('sender'),
    totalRecipients: unique('recipient')
  });
});

app.delete('/api/admin/greetings/:id', requireAdmin, async (req, res) => {
  try {
    const rows = await readGreetings();
    const record = rows.find(row => row.id === req.params.id);
    if (!record) return res.status(404).json({ error: 'Greeting not found.' });
    const remaining = rows.filter(row => row.id !== req.params.id);
    await writeGreetings(remaining);
    if (record.photo && record.photo.startsWith('/uploads/')) {
      const filename = path.basename(record.photo);
      await fs.rm(path.join(UPLOAD_DIR, filename), { force: true });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete greeting failed:', error);
    return res.status(500).json({ error: 'Could not delete this greeting.' });
  }
});

app.get(['/g/:id', '/card/:id'], (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.use(express.static(PUBLIC_DIR));
app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

app.listen(PORT, () => {
  console.log(`EVERGREEN CHRISTMAS is running at http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin.html`);
  if (!ADMIN_PASSWORD) console.warn('IMPORTANT: Set ADMIN_PASSWORD in your .env file before using the admin dashboard.');
});
