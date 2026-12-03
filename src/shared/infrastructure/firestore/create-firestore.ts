import { getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { env } from '@/src/config/env';

// settings() can only be called once per instance, and getFirestore returns the same instance
const initializedInstances = new WeakSet<Firestore>();

/**
 * Credentials come from the environment (Application Default Credentials), never from code:
 * - On GCP (Cloud Run, Functions) they are automatic.
 * - Locally: GOOGLE_APPLICATION_CREDENTIALS=/path/key.json, or FIRESTORE_EMULATOR_HOST for the emulator.
 */
export function createFirestore(): Firestore {
  // Reuse the default app: initializeApp throws if it is called twice (e.g. several test modules)
  const app = getApps()[0] ?? initializeApp({ projectId: env.FIREBASE_PROJECT_ID });
  const firestore = getFirestore(app, env.FIRESTORE_DATABASE_ID);
  // Domain models have optional fields; without this Firestore rejects `undefined`
  if (!initializedInstances.has(firestore)) {
    firestore.settings({ ignoreUndefinedProperties: true });
    initializedInstances.add(firestore);
  }
  return firestore;
}
