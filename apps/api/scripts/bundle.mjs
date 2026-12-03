// Bundles the compiled API into one file, so a cold start reads one script instead of hundreds of
// modules from node_modules. Run after `tsc`; the result is dist-bundle/main.mjs.
import { build } from 'esbuild';

// Nest loads these only when an app uses them; this one does not, so they stay unresolved
const optional = [
  '@nestjs/microservices',
  '@nestjs/microservices/*',
  '@nestjs/websockets',
  '@nestjs/websockets/*',
  '@nestjs/platform-express',
  'class-transformer',
  'class-validator',
  '@fastify/view',
  'pino-pretty',
  '@fastify/multipart',
  '@fastify/middie',
  '@nestjs/platform-socket.io',
];

await build({
  entryPoints: ['dist/main.js'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: 'dist-bundle/main.mjs',
  external: optional,
  sourcemap: true,
  logLevel: 'warning',
  // Some dependencies are CommonJS and call require(); give the bundle a require of its own
  banner: {
    js: "import { createRequire as __hxRequire } from 'node:module'; const require = __hxRequire(import.meta.url);",
  },
});
