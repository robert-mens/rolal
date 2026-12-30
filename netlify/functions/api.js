// Netlify Function entry: wraps the Express app.
// Mark hosted Netlify runtime explicitly before loading server modules (AWS Lambda does not always set process.env.NETLIFY at runtime).
process.env.NETLIFY = process.env.NETLIFY || 'true';
const serverless = require('serverless-http');
const { app } = require('../../server/server');

exports.handler = serverless(app);
