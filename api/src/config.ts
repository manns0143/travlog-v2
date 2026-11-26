function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  mongoUri: required('MONGODB_URI'),
  firebaseProjectId: required('FIREBASE_PROJECT_ID'),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Render sets RENDER_GIT_COMMIT, so /health shows which commit is live
  version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? 'dev',
};
