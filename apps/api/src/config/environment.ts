type Environment = Record<string, string | undefined>;

function normalizeMongoUri(uri: string): string {
  const prefix = 'mongodb+srv://';
  if (!uri.startsWith(prefix)) {
    return uri;
  }

  const remainder = uri.slice(prefix.length);
  const credentialEnd = remainder.lastIndexOf('@');
  if (credentialEnd < 0) {
    return uri;
  }

  const credentials = remainder.slice(0, credentialEnd);
  const host = remainder.slice(credentialEnd + 1);
  const passwordStart = credentials.indexOf(':');
  if (passwordStart < 0) {
    return uri;
  }

  const username = credentials.slice(0, passwordStart);
  const password = credentials.slice(passwordStart + 1).replaceAll('@', '%40');
  return `${prefix}${username}:${password}@${host}`;
}

function ensureDatabaseName(uri: string): string {
  const separator = uri.indexOf('://');
  if (separator < 0) {
    return uri;
  }

  const rest = uri.slice(separator + 3);
  const pathStart = rest.indexOf('/');
  const queryStart = rest.indexOf('?');

  if (pathStart < 0) {
    if (queryStart < 0) {
      return `${uri}/test`;
    }
    return `${uri.slice(0, separator + 3)}`
      + `${rest.slice(0, queryStart)}`
      + `/test`
      + rest.slice(queryStart);
  }

  const authority = rest.slice(0, pathStart);
  const suffix = rest.slice(pathStart + 1);
  const suffixQueryStart = suffix.indexOf('?');
  const databaseName = (suffixQueryStart < 0
    ? suffix
    : suffix.slice(0, suffixQueryStart))
    .trim()
    .replace(/^\/+/, '');

  if (databaseName) {
    return uri;
  }

  const query = suffixQueryStart < 0 ? '' : suffix.slice(suffixQueryStart);
  return `${uri.slice(0, separator + 3)}${authority}/test${query}`;
}

export function validateEnvironment(
  environment: Environment,
): Environment & { MONGODB_URI: string; FRONTEND_URL: string } {
  const databaseUrl = environment.MONGODB_URI
    ? ensureDatabaseName(normalizeMongoUri(environment.MONGODB_URI))
    : undefined;
  const frontendUrl = environment.FRONTEND_URL;

  if (!databaseUrl) {
    throw new Error('MONGODB_URI must be configured.');
  }

  if (!frontendUrl) {
    throw new Error('FRONTEND_URL must be configured.');
  }

  try {
    new URL(databaseUrl);
  } catch {
    throw new Error('MONGODB_URI must be a valid URL.');
  }

  try {
    new URL(frontendUrl);
  } catch {
    throw new Error('FRONTEND_URL must be a valid URL.');
  }

  return {
    ...environment,
    MONGODB_URI: databaseUrl,
    FRONTEND_URL: frontendUrl,
  };
}
