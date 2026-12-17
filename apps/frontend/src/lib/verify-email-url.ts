interface VerifyEmailPathOptions {
  email?: string;
  redirectTo?: string;
  codeSent?: boolean;
  basePath?: string;
}

export function getVerifyEmailPath({
  email,
  redirectTo,
  codeSent = false,
  basePath = '/verify-email',
}: VerifyEmailPathOptions = {}) {
  const params = new URLSearchParams();

  if (email) {
    params.set('email', email);
  }

  if (codeSent) {
    params.set('codeSent', '1');
  }

  if (redirectTo && redirectTo !== '/') {
    params.set('redirectTo', redirectTo);
  }

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
