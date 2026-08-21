require('reflect-metadata');
require('dotenv').config();
const { NestFactory } = require('@nestjs/core');
const { Module } = require('@nestjs/common');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const nodemailer = require('nodemailer');
const { v2: cloudinary } = require('cloudinary');

const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true }));

const Task = mongoose.model('Task', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  description: { type: String, default: '', maxlength: 4000 },
  status: { type: String, enum: ['todo', 'in_progress', 'done'], default: 'todo', index: true },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium', index: true },
  dueDate: Date,
  location: { type: String, trim: true },
  attachments: [{ url: String, name: String, mimetype: String }]
}, { timestamps: true }));

class AppModule {}
Module({})(AppModule);

const allowedStatuses = ['todo', 'in_progress', 'done'];
const allowedPriorities = ['low', 'medium', 'high'];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 3 } });

function appError(message, status = 400) { const e = new Error(message); e.status = status; return e; }
function validateTask(input, partial = false) {
  if (!partial && (!input.title || !input.title.trim())) throw appError('Title is required.');
  if (input.title !== undefined && input.title.trim().length > 140) throw appError('Title must be 140 characters or fewer.');
  if (input.status && !allowedStatuses.includes(input.status)) throw appError('Invalid status.');
  if (input.priority && !allowedPriorities.includes(input.priority)) throw appError('Invalid priority.');
  if (input.dueDate && Number.isNaN(Date.parse(input.dueDate))) throw appError('Invalid due date.');
}
function auth(req) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) throw appError('Authentication required.', 401);
  try { return jwt.verify(token, process.env.JWT_SECRET || 'development-only-secret'); }
  catch { throw appError('Invalid or expired token.', 401); }
}
async function weatherFor(location) {
  if (!location) return null;
  if (!process.env.OPENWEATHER_API_KEY) return { location, unavailable: true, message: 'Add OPENWEATHER_API_KEY to enable live weather.' };
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&units=metric&appid=${process.env.OPENWEATHER_API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) return { location, unavailable: true, message: 'Weather is unavailable for this location.' };
  const data = await response.json();
  return { location: data.name, temperature: Math.round(data.main.temp), condition: data.weather?.[0]?.main, icon: data.weather?.[0]?.icon };
}
async function sendEmail(to, subject, text) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return;
  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
}
async function saveAttachments(files) {
  if (!files?.length) return [];
  if (!process.env.CLOUDINARY_CLOUD_NAME) return files.map(f => ({ name: f.originalname, mimetype: f.mimetype, url: null }));
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  return Promise.all(files.map(file => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'auto', folder: 'taskflow' },
      (err, result) => err ? reject(err) : resolve({ name: file.originalname, mimetype: file.mimetype, url: result.secure_url })
    );
    stream.end(file.buffer);
  })));
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: { origin: (process.env.CLIENT_ORIGIN || 'http://localhost:3000').split(','), credentials: true } });
  const express = app.getHttpAdapter().getInstance();
  express.use(require('express').json());
  express.get('/health', (_, res) => res.json({ ok: true }));
  express.post('/auth/register', async (req, res, next) => { try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !email?.includes('@') || !password || password.length < 8) throw appError('Name, valid email, and password (8+ characters) are required.');
    if (await User.exists({ email: email.toLowerCase() })) throw appError('An account with that email already exists.', 409);
    const user = await User.create({ name: name.trim(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12) });
    const token = jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET || 'development-only-secret', { expiresIn: '7d' });
    res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (e) { next(e); } });
  express.post('/auth/login', async (req, res, next) => { try {
    const user = await User.findOne({ email: req.body.email?.toLowerCase() });
    if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) throw appError('Invalid email or password.', 401);
    const token = jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET || 'development-only-secret', { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (e) { next(e); } });
  express.get('/tasks', async (req, res, next) => { try {
    const user = auth(req); const { status, priority, startDate, endDate, search } = req.query;
    const filter = { userId: user.sub }; if (status) filter.status = status; if (priority) filter.priority = priority;
    if (startDate || endDate) filter.dueDate = { ...(startDate && { $gte: new Date(startDate) }), ...(endDate && { $lte: new Date(endDate) }) };
    if (search) filter.$or = [{ title: new RegExp(search, 'i') }, { description: new RegExp(search, 'i') }];
    const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(50, Math.max(1, Number(req.query.limit) || 8));
    const [items, total] = await Promise.all([Task.find(filter).sort({ dueDate: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit), Task.countDocuments(filter)]);
    res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (e) { next(e); } });
  express.post('/tasks', upload.array('attachments', 3), async (req, res, next) => { try {
    const user = auth(req); validateTask(req.body); const attachments = await saveAttachments(req.files);
    const task = await Task.create({ ...req.body, title: req.body.title.trim(), userId: user.sub, dueDate: req.body.dueDate || undefined, attachments });
    const owner = await User.findById(user.sub); sendEmail(owner.email, 'Task created', `Your task “${task.title}” was created.`).catch(console.error);
    res.status(201).json(task);
  } catch (e) { next(e); } });
  express.get('/tasks/:id', async (req, res, next) => { try { const user = auth(req); const task = await Task.findOne({ _id: req.params.id, userId: user.sub }); if (!task) throw appError('Task not found.', 404); res.json({ ...task.toObject(), weather: await weatherFor(task.location) }); } catch (e) { next(e); } });
  express.patch('/tasks/:id', upload.array('attachments', 3), async (req, res, next) => { try {
    const user = auth(req); validateTask(req.body, true); const before = await Task.findOne({ _id: req.params.id, userId: user.sub }); if (!before) throw appError('Task not found.', 404);
    const attachments = [...before.attachments, ...(await saveAttachments(req.files))]; const task = await Task.findByIdAndUpdate(before.id, { ...req.body, dueDate: req.body.dueDate || before.dueDate, attachments }, { new: true });
    if (before.status !== 'done' && task.status === 'done') { const owner = await User.findById(user.sub); sendEmail(owner.email, 'Task completed', `Nice work — “${task.title}” is done.`).catch(console.error); }
    res.json(task);
  } catch (e) { next(e); } });
  express.delete('/tasks/:id', async (req, res, next) => { try { const user = auth(req); const task = await Task.findOneAndDelete({ _id: req.params.id, userId: user.sub }); if (!task) throw appError('Task not found.', 404); res.status(204).end(); } catch (e) { next(e); } });
  express.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ message: err.status ? err.message : 'Something went wrong.' }); });
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/taskflow');
  await app.listen(process.env.PORT || 4000); console.log(`API running on http://localhost:${process.env.PORT || 4000}`);
}
bootstrap();
