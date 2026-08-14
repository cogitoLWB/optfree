export type OtpAlgorithm = "SHA1" | "SHA256" | "SHA512";

export interface OtpAccount {
  id: string;
  issuer: string;
  label: string;
  secret: string;
  algorithm: OtpAlgorithm;
  digits: 6 | 8;
  period: number;
  createdAt: string;
}

export interface SyncCredentials {
  id: string;
  key: string;
}

export interface VaultData {
  schema: 1;
  accounts: OtpAccount[];
  sync?: SyncCredentials;
  updatedAt: string;
}

export interface EncryptedVault {
  format: "optfree-v1";
  kdf: {
    name: "PBKDF2-SHA256";
    iterations: number;
    salt: string;
  };
  cipher: {
    name: "AES-256-GCM";
    iv: string;
    data: string;
  };
}

export interface SyncEnvelope {
  version: number;
  vault: EncryptedVault;
  updatedAt: string;
}
