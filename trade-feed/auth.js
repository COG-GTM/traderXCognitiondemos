const crypto = require('crypto');

const ACCOUNT_TOPIC = /^\/accounts\/-?[0-9]{1,10}\/(trades|positions)$/;

// Service identities, the env var holding each one's token, and the topics/types each may use.
const SERVICES = {
  'trade-service': {
    tokenEnv: 'TRADE_FEED_TRADE_SERVICE_TOKEN',
    publish: [{ topic: /^\/trades$/, type: 'TradeOrder' }],
    subscribe: []
  },
  'trade-processor': {
    tokenEnv: 'TRADE_FEED_TRADE_PROCESSOR_TOKEN',
    publish: [
      { topic: /^\/accounts\/-?[0-9]{1,10}\/trades$/, type: 'Trade' },
      { topic: /^\/accounts\/-?[0-9]{1,10}\/positions$/, type: 'Position' }
    ],
    subscribe: [/^\/trades$/]
  }
};

const MIN_TOKEN_LENGTH = 32;
const DEFAULT_ALLOWED_ORIGINS = 'http://localhost:8080,http://localhost:18093,http://localhost:18094';

function loadConfig(env) {
  const serviceTokens = new Map();
  for (const [name, service] of Object.entries(SERVICES)) {
    const token = env[service.tokenEnv] || '';
    if (token.length < MIN_TOKEN_LENGTH) {
      throw new Error(`${service.tokenEnv} must be a secret of at least ${MIN_TOKEN_LENGTH} characters (e.g. openssl rand -hex 32)`);
    }
    serviceTokens.set(name, token);
  }
  if (serviceTokens.get('trade-service') === serviceTokens.get('trade-processor')) {
    throw new Error('TRADE_FEED_TRADE_SERVICE_TOKEN and TRADE_FEED_TRADE_PROCESSOR_TOKEN must differ');
  }
  return {
    port: env.TRADE_FEED_PORT || 18086,
    serviceTokens,
    allowedOrigins: (env.TRADE_FEED_ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
      .split(',').map((s) => s.trim()).filter(Boolean)
  };
}

// A service token maps to that service's identity; no token is a read-only UI viewer; a wrong token is refused.
function authenticate(handshakeAuth, config) {
  const token = handshakeAuth && typeof handshakeAuth.token === 'string' ? handshakeAuth.token : '';
  if (!token) return { kind: 'viewer', name: 'viewer' };
  const presented = crypto.createHash('sha256').update(token).digest();
  for (const [name, serviceToken] of config.serviceTokens) {
    const expected = crypto.createHash('sha256').update(serviceToken).digest();
    if (crypto.timingSafeEqual(presented, expected)) return { kind: 'service', name };
  }
  return null;
}

function canSubscribe(identity, topic) {
  if (typeof topic !== 'string') return false;
  if (identity.kind === 'viewer') return ACCOUNT_TOPIC.test(topic);
  return SERVICES[identity.name].subscribe.some((re) => re.test(topic));
}

function canPublish(identity, data) {
  if (identity.kind !== 'service' || !data || typeof data !== 'object') return false;
  if (typeof data.topic !== 'string' || typeof data.type !== 'string') return false;
  return SERVICES[identity.name].publish.some((rule) => rule.topic.test(data.topic) && rule.type === data.type);
}

// Browsers always send Origin; the Java services send none and are gated by their token instead.
function isOriginAllowed(origin, allowedOrigins) {
  return !origin || allowedOrigins.includes(origin);
}

module.exports = { loadConfig, authenticate, canSubscribe, canPublish, isOriginAllowed };
