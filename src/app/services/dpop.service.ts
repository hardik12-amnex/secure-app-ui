import { Injectable } from '@angular/core';

/**
 * DPoP (Demonstration of Proof-of-Possession) Service — HttpOnly Cookie Mode
 *
 * Uses the browser's WebCrypto API to:
 * 1. Generate an ECDSA P-256 keypair (public key exported as JWK for the proof header)
 * 2. Build DPoP proof JWTs (typ=dpop+jwt, alg=ES256)
 * 3. Sign proofs with the private key
 *
 * No `ath` claim is included because the JWT access token is stored in an HttpOnly
 * cookie and is inaccessible to JavaScript.
 *
 * The keypair lives exclusively in memory; it is cleared on logout or page refresh.
 */
@Injectable({ providedIn: 'root' })
export class DpopService {

  private keyPair: CryptoKeyPair | null = null;
  private jwkPublicKey: JsonWebKey | null = null;

  /** Generate a new ECDSA P-256 keypair (called once on login). */
  async generateKeyPair(): Promise<void> {
    this.keyPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,    // extractable: true so the public key can be exported as JWK for the proof header
      ['sign', 'verify']
    );
    this.jwkPublicKey = await crypto.subtle.exportKey('jwk', this.keyPair.publicKey);
  }

  /** Check if a keypair has been generated */
  hasKeyPair(): boolean {
    return this.keyPair !== null && this.jwkPublicKey !== null;
  }

  /** Clear the keypair (on logout) */
  clearKeyPair(): void {
    this.keyPair = null;
    this.jwkPublicKey = null;
  }

  /**
   * Create a DPoP proof JWT for the given HTTP method and URI.
   *
   * JWT structure:
   *   Header:    { typ: "dpop+jwt", alg: "ES256", jwk: <public-key> }
   *   Payload:   { jti: <uuid>, htm: <method>, htu: <uri>, iat: <epoch-seconds> }
   *   Signature: ECDSA P-256 with SHA-256
   *
   * Note: No `ath` claim included because the JWT is stored in an HttpOnly cookie
   * (inaccessible to JavaScript). The DPoP proof still binds to the specific request
   * method/URI and proves possession of the keypair.
   */
  async createProof(method: string, uri: string): Promise<string> {
    if (!this.keyPair || !this.jwkPublicKey) {
      throw new Error('DPoP keypair not generated. Call generateKeyPair() first.');
    }

    // Build the header
    const header = {
      typ: 'dpop+jwt',
      alg: 'ES256',
      jwk: {
        kty: this.jwkPublicKey.kty,
        crv: this.jwkPublicKey.crv,
        x: this.jwkPublicKey.x,
        y: this.jwkPublicKey.y
      }
    };

    // Build the payload
    const payload = {
      jti: this.generateUUID(),
      htm: method.toUpperCase(),
      htu: uri,
      iat: Math.floor(Date.now() / 1000)
    };

    // Encode header and payload
    const encodedHeader = this.base64UrlEncode(JSON.stringify(header));
    const encodedPayload = this.base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    // Sign with ECDSA P-256 / SHA-256
    const signatureBuffer = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      this.keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );

    // Convert raw r||s bytes to Base64URL
    const signatureBytes = new Uint8Array(signatureBuffer);
    const encodedSignature = this.base64UrlEncodeBuffer(signatureBytes);

    return `${signingInput}.${encodedSignature}`;
  }

  // ─── Utility Methods ──────────────────────────────────────────

  private base64UrlEncode(str: string): string {
    const bytes = new TextEncoder().encode(str);
    return this.base64UrlEncodeBuffer(bytes);
  }

  private base64UrlEncodeBuffer(buffer: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < buffer.byteLength; i++) {
      binary += String.fromCharCode(buffer[i]);
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  private generateUUID(): string {
    // Use crypto.randomUUID if available, fallback to manual
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}
