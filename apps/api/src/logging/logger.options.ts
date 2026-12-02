import type { Params } from 'nestjs-pino';
import type { Env } from '../config/env.js';

export function loggerOptions(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      base: { node: env.NODE_ID },
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      customLogLevel: (request, response, error) => {
        if (error || response.statusCode >= 500) return 'error';
        if (response.statusCode >= 400) return 'warn';
        // Frequent successful probes would drown out everything else
        return request.url?.startsWith('/api/health/') ? 'debug' : 'info';
      },
    },
  };
}
