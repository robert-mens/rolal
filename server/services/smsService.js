/**
 * SMS Service (AkomaSMS & Vonage Integration)
 * RolalBet UK Sportsbook Platform
 */

const https = require('https');
const querystring = require('querystring');

const VONAGE_API_KEY = process.env.VONAGE_API_KEY;
const VONAGE_API_SECRET = process.env.VONAGE_API_SECRET;
const VONAGE_FROM = process.env.VONAGE_FROM || 'RolalBet';

const AKOMA_API_KEY = process.env.AKOMA_API_KEY;
const AKOMA_SENDER_ID = process.env.AKOMA_SENDER_ID || 'RolalBet';

/**
 * Send an SMS via AkomaSMS REST API
 */
function sendViaAkoma({ to, text, sender, apiKey }) {
  const key = apiKey || AKOMA_API_KEY;
  if (!key) {
    return Promise.reject(new Error('AkomaSMS API key is missing. Set AKOMA_API_KEY in .env.'));
  }

  const senderId = sender || AKOMA_SENDER_ID;
  const recipients = Array.isArray(to) ? to : [to];

  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      sender: senderId,
      message: text,
      recipients: recipients
    });

    const req = https.request('https://akomasms.com/api/v1/sms/send', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 12000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({
              success: true,
              provider: 'akomasms',
              status: res.statusCode,
              data: parsed.data || parsed,
              requestId: (parsed.meta && parsed.meta.request_id) || null,
              raw: parsed
            });
          } else {
            const errDetail = (parsed.errors && JSON.stringify(parsed.errors)) || parsed.message || body;
            const err = new Error(`AkomaSMS error (${res.statusCode}): ${errDetail}`);
            err.statusCode = res.statusCode;
            err.details = parsed;
            reject(err);
          }
        } catch (e) {
          reject(new Error(`AkomaSMS non-JSON response (${res.statusCode}): ${body}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('AkomaSMS request timed out after 12s'));
    });

    req.on('error', err => reject(err));
    req.write(payload);
    req.end();
  });
}

/**
 * Retrieve Sender IDs registered under the AkomaSMS account
 */
function getAkomaSenderIds(apiKey) {
  const key = apiKey || AKOMA_API_KEY;
  return new Promise((resolve, reject) => {
    const req = https.request('https://akomasms.com/api/v1/sender-ids', {
      method: 'GET',
      headers: {
        'x-api-key': key,
        'Accept': 'application/json'
      },
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          reject(new Error(`Failed to parse Akoma response: ${body}`));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

/**
 * Submit a new Sender ID for approval on AkomaSMS
 */
function requestAkomaSenderId({ senderId, purpose, apiKey }) {
  const key = apiKey || AKOMA_API_KEY;
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      sender_id: senderId,
      purpose: purpose || 'Verification and alert notifications for UK sports betting platform'
    });

    const req = https.request('https://akomasms.com/api/v1/sender-ids', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          reject(new Error(`Failed to parse Akoma response: ${body}`));
        }
      });
    });

    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

/**
 * Retrieve SMS transmission logs from AkomaSMS
 */
function getAkomaSmsLogs(apiKey) {
  const key = apiKey || AKOMA_API_KEY;
  return new Promise((resolve, reject) => {
    const req = https.request('https://akomasms.com/api/v1/sms', {
      method: 'GET',
      headers: {
        'x-api-key': key,
        'Accept': 'application/json'
      },
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          reject(new Error(`Failed to parse Akoma response: ${body}`));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

/**
 * Send an SMS via Vonage REST API
 */
function sendViaNexmo({ to, text }) {
  return new Promise((resolve, reject) => {
    const payload = querystring.stringify({
      api_key: VONAGE_API_KEY,
      api_secret: VONAGE_API_SECRET,
      from: VONAGE_FROM,
      to,
      text
    });

    const req = https.request('https://rest.nexmo.com/sms/json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 10000
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const msg = parsed.messages && parsed.messages[0];
          if (msg && msg.status === '0') {
            resolve({ success: true, provider: 'vonage', messageId: msg['message-id'] });
          } else {
            const errText = (msg && msg['error-text']) || `Vonage status ${msg && msg.status}`;
            reject(new Error(errText));
          }
        } catch (e) {
          reject(new Error(`Vonage non-JSON response: ${body}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Vonage SMS request timed out after 10s'));
    });

    req.on('error', (err) => reject(err));

    req.write(payload);
    req.end();
  });
}

/**
 * Sends a 6-digit SMS verification code to a mobile number
 * Prioritizes AkomaSMS if configured, otherwise falls back to Vonage.
 */
async function sendVerificationCodeSms({ phone, code, fullName, provider = 'auto', sender }) {
  const cleanPhone = String(phone || '').replace(/\s+/g, '');
  const cleanCode  = String(code  || '').trim();

  if (!cleanPhone || !cleanCode) {
    throw new Error('Phone number and verification code are required to send SMS.');
  }

  const name = (fullName && String(fullName).trim()) || 'Player';
  const text = `RolalBet UK: Hi ${name}, your verification code is ${cleanCode}. Valid for 5 minutes. Do not share this code.`;

  if (provider === 'akomasms' || (provider === 'auto' && AKOMA_API_KEY)) {
    try {
      return await sendViaAkoma({ to: cleanPhone, text, sender });
    } catch (akomaErr) {
      if (provider === 'akomasms') throw akomaErr;
      console.warn('[SMS] AkomaSMS failed, trying Vonage fallback:', akomaErr.message);
    }
  }

  if (VONAGE_API_KEY && VONAGE_API_SECRET) {
    return sendViaNexmo({ to: cleanPhone, text });
  }

  throw new Error('SMS service is not properly configured. Check AKOMA_API_KEY or VONAGE credentials.');
}

/**
 * Send an arbitrary custom SMS text message
 */
async function sendCustomSms({ to, text, sender, provider = 'auto', apiKey }) {
  const cleanPhone = String(to || '').replace(/\s+/g, '');
  const cleanText = String(text || '').trim();
  if (!cleanPhone || !cleanText) {
    throw new Error('Recipient phone number and message text are required.');
  }

  if (provider === 'akomasms' || (provider === 'auto' && (apiKey || AKOMA_API_KEY))) {
    try {
      return await sendViaAkoma({ to: cleanPhone, text: cleanText, sender, apiKey });
    } catch (akomaErr) {
      if (provider === 'akomasms' || apiKey) throw akomaErr;
      console.warn('[SMS] AkomaSMS failed, trying Vonage fallback:', akomaErr.message);
    }
  }

  if (VONAGE_API_KEY && VONAGE_API_SECRET) {
    return sendViaNexmo({ to: cleanPhone, text: cleanText });
  }

  throw new Error('SMS service is not configured (missing AKOMA_API_KEY or VONAGE credentials).');
}

module.exports = {
  sendVerificationCodeSms,
  sendCustomSms,
  sendViaAkoma,
  getAkomaSenderIds,
  requestAkomaSenderId,
  getAkomaSmsLogs,
  sendViaNexmo
};
