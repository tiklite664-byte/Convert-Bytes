import assert from 'node:assert/strict';
import test from 'node:test';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  mapFirebaseAuthError,
  OperationType,
  testFirestoreConnection,
} from './firebase';

test('Firebase config is valid and targets the provisioned named Firestore database', () => {
  assert.equal(isFirebaseConfigured(), true);
  assert.equal(firebaseConfig.projectId, 'tranquil-tokenizer-7vc14');
  assert.equal(
    firebaseConfig.firestoreDatabaseId,
    'ai-studio-cloudconvert-d3ca2d42-32ce-472d-bb1e-650e6be9970b'
  );
  assert.equal(db.toJSON() !== null, true);
  assert.equal(
    (db as unknown as { _databaseId?: { database?: string } })._databaseId?.database,
    firebaseConfig.firestoreDatabaseId
  );
});

test('Firestore client uses adaptive XHR transport with useFetchStreams disabled to prevent FetchXmlHttp AbortError', () => {
  const settings = (
    db as unknown as {
      _settings?: {
        experimentalForceLongPolling?: boolean;
        experimentalAutoDetectLongPolling?: boolean;
        useFetchStreams?: boolean;
      };
    }
  )._settings;
  assert.notEqual(settings?.experimentalForceLongPolling, true);
  assert.equal(settings?.experimentalAutoDetectLongPolling, true);
  assert.equal(settings?.useFetchStreams, false);
});

test('handleFirestoreError emits structured JSON matching FirestoreErrorInfo', () => {
  const origConsoleError = console.error;
  const logged: unknown[] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  try {
    assert.throws(
      () => {
        handleFirestoreError(new Error('Missing or insufficient permissions.'), OperationType.GET, 'users/test-uid');
      },
      (err: unknown) => {
        assert.ok(err instanceof Error);
        const parsed = JSON.parse(err.message);
        assert.equal(parsed.error, 'Missing or insufficient permissions.');
        assert.equal(parsed.operationType, 'get');
        assert.equal(parsed.path, 'users/test-uid');
        assert.ok(parsed.authInfo && typeof parsed.authInfo === 'object');
        assert.ok(Array.isArray(parsed.authInfo.providerInfo));
        return true;
      }
    );
    assert.equal(logged.length, 1);
  } finally {
    console.error = origConsoleError;
  }
});

test('testFirestoreConnection skips cleanly when browser reports offline without logging false config error', async () => {
  const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origConsoleError = console.error;
  const logged: unknown[] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false },
    configurable: true,
    writable: true,
  });
  try {
    await testFirestoreConnection();
    assert.equal(logged.length, 0);
  } finally {
    console.error = origConsoleError;
    if (origNavigator) {
      Object.defineProperty(globalThis, 'navigator', origNavigator);
    } else {
      delete (globalThis as { navigator?: unknown }).navigator;
    }
  }
});

test('mapFirebaseAuthError returns clear human-readable auth error messages', () => {
  assert.match(mapFirebaseAuthError({ code: 'auth/popup-blocked' }), /allow popups/i);
  assert.match(mapFirebaseAuthError({ code: 'auth/network-request-failed' }), /network error/i);
  assert.match(mapFirebaseAuthError({ code: 'EMAIL_NOT_VERIFIED' }), /not verified/i);
});
