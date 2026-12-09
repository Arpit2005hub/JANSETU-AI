import 'dotenv/config';
import { createApp } from './src/server/app.ts';
import { getEnvironmentDiagnostics } from './src/server/geminiClient.ts';

async function startServer() {
  const diag = getEnvironmentDiagnostics();
  let boundPort = diag.port;

  const app = await createApp({
    enableFrontendMiddleware: true,
    defaultPort: diag.port,
    getLoopbackBaseUrl: () => `http://127.0.0.1:${boundPort}`,
  });

  const server = app.listen(diag.port, '0.0.0.0', () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      boundPort = addr.port;
    }
    const modeLabel = diag.geminiConfigured ? 'AI Integration Active' : 'AI Integration Pending (Demo Mode)';
    console.log(
      `JANSETU AI Platform listening on http://0.0.0.0:${boundPort} [${diag.nodeEnv}] — ${modeLabel}`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}; closing HTTP server cleanly.`);
    const forceTimer = setTimeout(() => {
      console.error('Forced server exit after graceful shutdown timeout.');
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
