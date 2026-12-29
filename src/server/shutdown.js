// Stop accepting requests on both ports before releasing the databases they use.
export function createShutdown(servers, connections) {
  let pending;
  return function shutdown() {
    pending ??= drain(servers, connections);
    return pending;
  };
}

async function drain(servers, connections) {
  const http = await Promise.allSettled(servers.map(server => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  })));
  const mongo = await Promise.allSettled(connections.map(connection => connection.close()));
  if ([...http, ...mongo].some(result => result.status === 'rejected')) {
    throw new Error('Service shutdown failed');
  }
}
