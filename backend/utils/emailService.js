const nodemailer = require('nodemailer');
module.exports = async (to, subject, text) => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return;
  const client = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await client.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
};
