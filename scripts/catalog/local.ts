export function localDatabase(raw = process.env.CONCERT_DATABASE_URL) {
  if (!raw) throw Error('Set CONCERT_DATABASE_URL to a disposable local database');
  const url = new URL(raw);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.hostname !== '127.0.0.1' ||
    url.search ||
    url.hash ||
    !/^\/concert_test[a-z0-9_]*$/.test(url.pathname)
  )
    throw Error('Expected a loopback concert_test database');
  return url.toString();
}
