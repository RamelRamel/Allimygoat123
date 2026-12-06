import crypto from 'crypto';
import QRCode from 'qrcode';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : FALLBACK_SESSION_SECRET;
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, reason: 'Password must be at least 10 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one lowercase letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one number.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one symbol.' };
  }
  return { valid: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function computeHotp(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpToken(secretBase32: string, token: string): boolean {
  const cleanToken = token.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanToken)) return false;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (let offset = -1; offset <= 1; offset += 1) {
    const expected = computeHotp(secretBase32, currentStep + offset);
    if (
      expected.length === cleanToken.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(cleanToken))
    ) {
      return true;
    }
  }
  return false;
}

export function generateTotpUri(email: string, secretBase32: string): string {
  const issuer = encodeURIComponent('KnowYourRep');
  const label = encodeURIComponent(`KnowYourRep:${email}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateQrDataUrl(uri: string): Promise<string> {
  return QRCode.toDataURL(uri, {
    width: 220,
    margin: 2,
    color: {
      dark: '#0B1F3A',
      light: '#FFFFFF',
    },
  });
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashTokenValue(value: string, salt?: string): { salt: string; hash: string } {
  const finalSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHmac('sha256', finalSalt).update(value).digest('hex');
  return { salt: finalSalt, hash };
}

export function verifyHashedTokenValue(value: string, salt: string, expectedHash: string): boolean {
  const computed = crypto.createHmac('sha256', salt).update(value).digest('hex');
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateBackupCodes(count = 6): { plain: string[]; hashed: Array<{ salt: string; hash: string }> } {
  const plain: string[] = [];
  const hashed: Array<{ salt: string; hash: string }> = [];
  for (let i = 0; i < count; i += 1) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `${partA}-${partB}`;
    plain.push(code);
    hashed.push(hashTokenValue(code));
  }
  return { plain, hashed };
}

export interface SignedTokenPayload {
  sid: string;
  uid: string;
  purpose: 'session' | 'mfa_pending';
  exp: number;
}

export function signToken(payload: SignedTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySignedToken(token: string): SignedTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '169.254.169.254' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCaptchaChallenge(): { code: string; svgMarkup: string } {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CAPTCHA_ALPHABET[crypto.randomInt(0, CAPTCHA_ALPHABET.length)];
  }

  const width = 220;
  const height = 64;

  const noiseLines: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const x1 = crypto.randomInt(0, 40);
    const y1 = crypto.randomInt(8, height - 8);
    const cx1 = crypto.randomInt(50, 110);
    const cy1 = crypto.randomInt(4, height - 4);
    const cx2 = crypto.randomInt(115, 175);
    const cy2 = crypto.randomInt(4, height - 4);
    const x2 = crypto.randomInt(width - 40, width);
    const y2 = crypto.randomInt(8, height - 8);
    const opacity = (0.35 + crypto.randomInt(0, 25) / 100).toFixed(2);
    noiseLines.push(
      `<path d="M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}" fill="none" stroke="#64748B" stroke-width="1.3" opacity="${opacity}" />`
    );
  }

  const noiseDots: string[] = [];
  for (let i = 0; i < 24; i += 1) {
    const cx = crypto.randomInt(6, width - 6);
    const cy = crypto.randomInt(6, height - 6);
    const r = (1 + crypto.randomInt(0, 12) / 10).toFixed(1);
    const fill = i % 2 === 0 ? '#94A3B8' : '#CBD5E1';
    noiseDots.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" />`);
  }

  const glyphs: string[] = [];
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    const x = 22 + i * 31 + crypto.randomInt(-3, 4);
    const y = 41 + crypto.randomInt(-6, 7);
    const rot = crypto.randomInt(-18, 19);
    const fontSize = crypto.randomInt(26, 31);
    const fill = i % 2 === 0 ? '#0B1F3A' : '#163864';
    glyphs.push(
      `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="${fontSize}" font-weight="700" fill="${fill}" letter-spacing="1">${ch}</text>`
    );
  }

  const svgMarkup = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Security verification code">`,
    `<rect width="${width}" height="${height}" fill="#F8FAFC" />`,
    `<line x1="0" y1="22" x2="${width}" y2="22" stroke="#E2E8F0" stroke-width="1" />`,
    `<line x1="0" y1="44" x2="${width}" y2="44" stroke="#E2E8F0" stroke-width="1" />`,
    ...noiseDots,
    ...noiseLines,
    ...glyphs,
    `</svg>`,
  ].join('');

  return { code, svgMarkup };
}

