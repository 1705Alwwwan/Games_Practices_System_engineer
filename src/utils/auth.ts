const ADMIN_SESSION_KEY = 'infradrill_admin_session_v1';

// SHA-256 hex digest of "admin:admin"
const EXPECTED_CREDENTIAL_SHA256 =
  '8da193366e1554c08b2870c50f737b9587c3372b656151c4a96028af26f51334';

function fnv1aDigest(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fnv1aDigest(input);
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<boolean> {
  const cleanUser = username.trim();
  const payload = `${cleanUser}:${password}`;

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await sha256Hex(payload);
    return digest === EXPECTED_CREDENTIAL_SHA256;
  }

  return fnv1aDigest(payload) === 'ef898f49';
}

export function isAdminSessionActive(): boolean {
  try {
    return (
      sessionStorage.getItem(ADMIN_SESSION_KEY) === 'authenticated' ||
      localStorage.getItem(ADMIN_SESSION_KEY) === 'authenticated'
    );
  } catch {
    return false;
  }
}

export function setAdminSessionActive(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'authenticated');
      localStorage.setItem(ADMIN_SESSION_KEY, 'authenticated');
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      localStorage.removeItem(ADMIN_SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}
