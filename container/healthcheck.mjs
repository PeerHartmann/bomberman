#!/usr/bin/env node
// Health probe inside the container (spec 05, section 4.5). Exit 0 if /health answers with 200, otherwise 1.
// The engine calls it through the health command that start.sh sets.
const response = await fetch("http://127.0.0.1:8080/health", { signal: AbortSignal.timeout(2000) }).catch(
  () => undefined,
);
process.exit(response?.status === 200 ? 0 : 1);
