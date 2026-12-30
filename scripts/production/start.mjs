import { ConfigurationError, database, settings } from './config.mjs';

process.umask(0o077);
const service = process.argv[2];
try {
  if (!['api', 'worker'].includes(service)) throw new ConfigurationError('Specify api or worker');
  const config = settings(service, process.env);
  const client = await database(service);
  if (service === 'worker') await import('../paper-worker.mjs');
  else {
    // The HTTPS listener replaces forwarding headers with the socket peer.
    process.env.BETTER_AUTH_TRUST_PROXY = '1';
    const { serve } = await import('./web.mjs');
    await serve(config, client);
  }
} catch (error) {
  // Database, filesystem and TLS errors may carry sensitive parameters.
  console.error(
    'Startup failed',
    error instanceof ConfigurationError ? error.message : (error.code ?? error.name),
  );
  process.exit(1);
}
