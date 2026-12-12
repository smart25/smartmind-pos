/**
 * SmartMind POS — Trusted Cloud Functions (2nd Gen) Deployable Entry Point
 *
 * This file is loaded by Firebase CLI during function discovery and deployment.
 * It enforces strict fail-closed regional resolution from deployment environment metadata:
 * - smartmind-pos-staging -> africa-south1
 * - gen-lang-client-0985802946 -> us-central1
 * - Missing metadata -> throws MISSING_PROJECT_CONFIGURATION
 * - Unknown metadata -> throws UNKNOWN_PROJECT_CONFIGURATION
 *
 * It contains NO silent fallback to ensure full compliance with the fail-closed deployment policy.
 */

import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as nodemailer from 'nodemailer';
import {
  resolveDeploymentRegion,
  resolveDeploymentDatabaseId,
  getOrInitServerAdmin,
  wrapCallable,
  executeProvisionBusinessAndPrimaryOwner,
  executeRepairBusinessOwnerAuth,
  executeSyncPosOperation,
  executeInviteAuthorizedStaff,
  executeSetTenantStatus,
  executeResetUserPassword,
  executeSyncPlatformAdminClaims,
  executeGrantPlatformAdminRole,
  executeManagePlatformSupportAdmin,
  GrantPlatformAdminRoleRequest,
  GrantPlatformAdminRoleResponse,
  ManagePlatformSupportAdminRequest,
  ManagePlatformSupportAdminResponse,
  SyncPlatformAdminClaimsResponse,
  ResetUserPasswordRequest,
  ProvisionBusinessRequest,
  ProvisionBusinessResponse,
  RepairBusinessOwnerAuthRequest,
  RepairBusinessOwnerAuthResponse,
  SyncOperationPayload,
  SyncOperationResponse,
  InviteAuthorizedStaffRequest,
  SetTenantStatusRequest,
  executeStartPlatformAdminSupportSession,
  executeEndPlatformAdminSupportSession,
  executeGetPlatformAdminSupportSession,
  StartPlatformAdminSupportSessionRequest,
  EndPlatformAdminSupportSessionRequest,
  PlatformAdminSupportSessionResponse,
  EXPECTED_FIREBASE_PROJECT_ID,
  STAGING_FIREBASE_PROJECT_ID,
  STAGING_FUNCTIONS_REGION,
  PRODUCTION_FUNCTIONS_REGION,
} from './core';

// Re-export all core types, constants, validators, and handlers
export * from './core';

/**
 * Resolved export-time deployment region and Firestore database ID.
 * Evaluated strictly during Firebase Functions discovery and module initialization.
 * Must resolve from trusted deployment environment metadata (GCLOUD_PROJECT, FIREBASE_PROJECT, etc.).
 * Strictly throws MISSING_PROJECT_CONFIGURATION, UNKNOWN_PROJECT_CONFIGURATION, or CROSS_ENVIRONMENT_VIOLATION if invalid.
 */
export const RESOLVED_DEPLOYMENT_REGION: 'africa-south1' | 'us-central1' =
  resolveDeploymentRegion();

export const RESOLVED_FIRESTORE_DATABASE_ID: string =
  resolveDeploymentDatabaseId();

export const CLOUD_FUNCTIONS_REGION = RESOLVED_DEPLOYMENT_REGION;

/**
 * Ensure the [DEFAULT] Firebase Admin app is initialized at module load time
 * in Cloud Functions runtime before firebase-functions/v2/https onCall middleware
 * verifies incoming Authorization Bearer ID tokens.
 * No-ops in unit-test environments.
 */
getOrInitServerAdmin();

export const provisionBusinessAndPrimaryOwner = wrapCallable<
  ProvisionBusinessRequest,
  ProvisionBusinessResponse
>(
  (drivers, auth, data) =>
    executeProvisionBusinessAndPrimaryOwner(
      drivers.dbDriver,
      drivers.authDirectory,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const repairBusinessOwnerAuth = wrapCallable<
  RepairBusinessOwnerAuthRequest,
  RepairBusinessOwnerAuthResponse
>(
  (drivers, auth, data) =>
    executeRepairBusinessOwnerAuth(
      drivers.dbDriver,
      drivers.authDirectory,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const syncPosOperation = wrapCallable<
  SyncOperationPayload,
  SyncOperationResponse
>(
  (drivers, auth, data) => executeSyncPosOperation(drivers.dbDriver, auth, data),
  RESOLVED_DEPLOYMENT_REGION
);

/** Alias exported for backward compatibility with callers using syncShopOperation */
export const syncShopOperation = syncPosOperation;

export const inviteAuthorizedStaff = wrapCallable<
  InviteAuthorizedStaffRequest,
  { status: 'created'; isIdempotentReplay?: boolean; staffUser: Record<string, any> }
>(
  (drivers, auth, data) =>
    executeInviteAuthorizedStaff(
      drivers.dbDriver,
      auth,
      data,
      drivers.authDirectory
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const setTenantStatus = wrapCallable<
  SetTenantStatusRequest,
  {
    businessId: string;
    status: 'active' | 'suspended';
    updatedAt: string;
    auditEventId: string;
    subscriptionEventId: string;
  }
>(
  (drivers, auth, data) => executeSetTenantStatus(drivers.dbDriver, auth, data),
  RESOLVED_DEPLOYMENT_REGION
);

export const startPlatformAdminSupportSession = wrapCallable<
  StartPlatformAdminSupportSessionRequest,
  PlatformAdminSupportSessionResponse
>(
  (drivers, auth, data) =>
    executeStartPlatformAdminSupportSession(
      drivers.dbDriver,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const endPlatformAdminSupportSession = wrapCallable<
  EndPlatformAdminSupportSessionRequest,
  PlatformAdminSupportSessionResponse
>(
  (drivers, auth, data) =>
    executeEndPlatformAdminSupportSession(
      drivers.dbDriver,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const getPlatformAdminSupportSession = wrapCallable<
  Record<string, never>,
  PlatformAdminSupportSessionResponse | null
>(
  (drivers, auth) =>
    executeGetPlatformAdminSupportSession(drivers.dbDriver, auth),
  RESOLVED_DEPLOYMENT_REGION
);

export const resetUserPassword = wrapCallable<
  ResetUserPasswordRequest,
  { success: boolean; message: string; targetUserId: string }
>(
  (drivers, auth, data) =>
    executeResetUserPassword(
      drivers.dbDriver,
      drivers.authDirectory,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const syncPlatformAdminClaims = wrapCallable<
  Record<string, never>,
  SyncPlatformAdminClaimsResponse
>(
  (drivers, auth) =>
    executeSyncPlatformAdminClaims(drivers.authDirectory, auth),
  RESOLVED_DEPLOYMENT_REGION
);

export const grantPlatformAdminRole = wrapCallable<
  GrantPlatformAdminRoleRequest,
  GrantPlatformAdminRoleResponse
>(
  (drivers, auth, data) =>
    executeGrantPlatformAdminRole(
      drivers.dbDriver,
      drivers.authDirectory,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

export const managePlatformSupportAdmin = wrapCallable<
  ManagePlatformSupportAdminRequest,
  ManagePlatformSupportAdminResponse
>(
  (drivers, auth, data) =>
    executeManagePlatformSupportAdmin(
      drivers.dbDriver,
      drivers.authDirectory,
      auth,
      data
    ),
  RESOLVED_DEPLOYMENT_REGION
);

const smtpPassSecret = defineSecret('SMTP_PASS');

/**
 * Sends a 100% branded SmartMind POS password reset email via custom SMTP
 * (`support@smartmindconcept.com`) using a clean `https://pos.smartmindconcept.com/reset-password?oobCode=...`
 * link so Firebase project IDs and `firebaseapp.com` URLs are never exposed.
 */
export const requestBrandedPasswordReset = onCall(
  {
    region: RESOLVED_DEPLOYMENT_REGION,
    secrets: [smtpPassSecret],
    invoker: 'public',
  },
  async (request) => {
    const rawEmail =
      typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
    if (!rawEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rawEmail)) {
      throw new HttpsError('invalid-argument', 'Please provide a valid email address.');
    }

    const smtpPass = (smtpPassSecret.value() || '').trim();
    if (!smtpPass) {
      throw new HttpsError(
        'failed-precondition',
        'Branded email transport is not configured yet (missing SMTP_PASS secret).'
      );
    }

    const serverAdmin = getOrInitServerAdmin();
    if (!serverAdmin?.auth) {
      throw new HttpsError(
        'internal',
        'Firebase Admin Auth is not initialized in this environment.'
      );
    }
    const adminAuth = serverAdmin.auth;

    // Anti-enumeration: if the email does not exist, still return success without revealing existence.
    let displayName = '';
    try {
      const userRecord = await adminAuth.getUserByEmail(rawEmail);
      if (userRecord.disabled) {
        return {
          status: 'ok',
          message: 'If an account exists for that email, a password reset link has been sent.',
        };
      }
      displayName = userRecord.displayName || '';
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        return {
          status: 'ok',
          message: 'If an account exists for that email, a password reset link has been sent.',
        };
      }
      throw new HttpsError('internal', 'Unable to process password reset request right now.');
    }

    const firebaseLink = await adminAuth.generatePasswordResetLink(rawEmail);
    const parsedUrl = new URL(firebaseLink);
    const oobCode = parsedUrl.searchParams.get('oobCode');
    if (!oobCode) {
      throw new HttpsError('internal', 'Failed to generate password reset code.');
    }

    const brandedResetUrl = `https://pos.smartmindconcept.com/reset-password?oobCode=${encodeURIComponent(
      oobCode
    )}`;

    const smtpHost = process.env.SMTP_HOST || 'smartmindconcept.com';
    const smtpPort = Number(process.env.SMTP_PORT || 465);
    const smtpUser = process.env.SMTP_USER || 'support@smartmindconcept.com';

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const safeGreeting = displayName ? `Hello ${displayName},` : 'Hello,';
    const htmlBody = `
      <div style="font-family: Arial, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px; border-radius: 12px 12px 0 0;">
          <h2 style="margin: 0; font-size: 18px;">SmartMind POS</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">Password Reset Request</p>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: 0; padding: 24px; border-radius: 0 0 12px 12px; background: #ffffff;">
          <p style="margin-top: 0;">${safeGreeting}</p>
          <p>We received a request to reset the SmartMind POS password for <strong>${rawEmail}</strong>.</p>
          <p style="margin: 24px 0;">
            <a href="${brandedResetUrl}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 22px; border-radius: 8px;">
              Reset Your Password
            </a>
          </p>
          <p style="font-size: 12px; color: #475569;">Or copy and paste this link into your browser:</p>
          <p style="font-size: 12px; word-break: break-all; color: #0f766e;">
            <a href="${brandedResetUrl}" style="color: #0f766e;">${brandedResetUrl}</a>
          </p>
          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 14px;">
            If you did not request a password reset, you can safely ignore this email.<br/>
            <strong>SmartMind POS Support</strong> · support@smartmindconcept.com
          </p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"SmartMind POS" <${smtpUser}>`,
      to: rawEmail,
      subject: 'Reset your SmartMind POS password',
      text: `${safeGreeting}\n\nReset your SmartMind POS password for ${rawEmail} using this link:\n${brandedResetUrl}\n\nIf you did not request this, you can safely ignore this email.\n\nSmartMind POS Team`,
      html: htmlBody,
    });

    return {
      status: 'ok',
      message: 'If an account exists for that email, a password reset link has been sent.',
    };
  }
);

let cachedLatestRelease: {
  fetchedAt: number;
  assets: Array<{ name: string; browser_download_url: string }>;
} | null = null;

/**
 * Permanent branded "Always Latest" download redirector mounted at
 * https://pos.smartmindconcept.com/download/{windows|mac-arm64|mac-intel|mac|android|ios}
 */
export const downloadLatestInstaller = onRequest(
  {
    region: RESOLVED_DEPLOYMENT_REGION,
    invoker: 'public',
  },
  async (req, res) => {
    const rawPath = (req.path || '').toLowerCase().replace(/\/+$/, '');
    const segment = rawPath.split('/').pop() || '';

    if (segment === 'android' || segment === 'ios' || segment === 'iphone' || segment === 'web') {
      res.redirect(302, 'https://pos.smartmindconcept.com');
      return;
    }

    const fallbackReleasePage = 'https://github.com/smart25/smartmind-pos/releases/latest';

    try {
      const now = Date.now();
      let assets = cachedLatestRelease && now - cachedLatestRelease.fetchedAt < 5 * 60 * 1000
        ? cachedLatestRelease.assets
        : null;

      if (!assets) {
        const ghRes = await fetch(
          'https://api.github.com/repos/smart25/smartmind-pos/releases/latest',
          {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'SmartMind-POS-Download-Redirector',
            },
          }
        );
        if (ghRes.ok) {
          const data: any = await ghRes.json();
          if (Array.isArray(data?.assets)) {
            const parsedAssets: Array<{ name: string; browser_download_url: string }> =
              data.assets.map((a: any) => ({
                name: String(a.name || ''),
                browser_download_url: String(a.browser_download_url || ''),
              }));
            assets = parsedAssets;
            cachedLatestRelease = { fetchedAt: now, assets: parsedAssets };
          }
        }
      }

      if (assets && assets.length > 0) {
        let matched: { name: string; browser_download_url: string } | undefined;

        if (segment === 'windows' || segment === 'win' || segment === 'exe') {
          matched = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));
        } else if (segment === 'mac-arm64' || segment === 'mac-silicon' || segment === 'mac') {
          matched =
            assets.find(
              (a) =>
                a.name.toLowerCase().endsWith('.dmg') &&
                a.name.toLowerCase().includes('arm64')
            ) || assets.find((a) => a.name.toLowerCase().endsWith('.dmg'));
        } else if (segment === 'mac-intel' || segment === 'mac-x64') {
          matched = assets.find(
            (a) =>
              a.name.toLowerCase().endsWith('.dmg') &&
              !a.name.toLowerCase().includes('arm64')
          );
        }

        if (matched?.browser_download_url) {
          res.set('Cache-Control', 'public, max-age=300');
          res.redirect(302, matched.browser_download_url);
          return;
        }
      }
    } catch (err) {
      console.error('[downloadLatestInstaller] Failed to resolve latest GitHub release:', err);
    }

    res.redirect(302, fallbackReleasePage);
  }
);

export const CLOUD_FUNCTIONS_MANIFEST = {
  runtime: 'nodejs22',
  region: RESOLVED_DEPLOYMENT_REGION,
  stagingRegion: STAGING_FUNCTIONS_REGION,
  productionRegion: PRODUCTION_FUNCTIONS_REGION,
  projectId: EXPECTED_FIREBASE_PROJECT_ID,
  firestoreDatabaseId: RESOLVED_FIRESTORE_DATABASE_ID,
  stagingProjectId: STAGING_FIREBASE_PROJECT_ID,
  requiresBlazePlan: true,
  endpoints: [
    'provisionBusinessAndPrimaryOwner',
    'repairBusinessOwnerAuth',
    'syncPosOperation',
    'syncShopOperation',
    'inviteAuthorizedStaff',
    'setTenantStatus',
    'resetUserPassword',
    'startPlatformAdminSupportSession',
    'endPlatformAdminSupportSession',
    'getPlatformAdminSupportSession',
    'syncPlatformAdminClaims',
    'grantPlatformAdminRole',
    'requestBrandedPasswordReset',
    'downloadLatestInstaller',
  ],
} as const;
