"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLOUD_FUNCTIONS_MANIFEST = exports.downloadLatestInstaller = exports.requestBrandedPasswordReset = exports.grantPlatformAdminRole = exports.syncPlatformAdminClaims = exports.resetUserPassword = exports.getPlatformAdminSupportSession = exports.endPlatformAdminSupportSession = exports.startPlatformAdminSupportSession = exports.setTenantStatus = exports.inviteAuthorizedStaff = exports.syncShopOperation = exports.syncPosOperation = exports.repairBusinessOwnerAuth = exports.provisionBusinessAndPrimaryOwner = exports.CLOUD_FUNCTIONS_REGION = exports.RESOLVED_FIRESTORE_DATABASE_ID = exports.RESOLVED_DEPLOYMENT_REGION = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const nodemailer = __importStar(require("nodemailer"));
const core_1 = require("./core");
// Re-export all core types, constants, validators, and handlers
__exportStar(require("./core"), exports);
/**
 * Resolved export-time deployment region and Firestore database ID.
 * Evaluated strictly during Firebase Functions discovery and module initialization.
 * Must resolve from trusted deployment environment metadata (GCLOUD_PROJECT, FIREBASE_PROJECT, etc.).
 * Strictly throws MISSING_PROJECT_CONFIGURATION, UNKNOWN_PROJECT_CONFIGURATION, or CROSS_ENVIRONMENT_VIOLATION if invalid.
 */
exports.RESOLVED_DEPLOYMENT_REGION = (0, core_1.resolveDeploymentRegion)();
exports.RESOLVED_FIRESTORE_DATABASE_ID = (0, core_1.resolveDeploymentDatabaseId)();
exports.CLOUD_FUNCTIONS_REGION = exports.RESOLVED_DEPLOYMENT_REGION;
/**
 * Ensure the [DEFAULT] Firebase Admin app is initialized at module load time
 * in Cloud Functions runtime before firebase-functions/v2/https onCall middleware
 * verifies incoming Authorization Bearer ID tokens.
 * No-ops in unit-test environments.
 */
(0, core_1.getOrInitServerAdmin)();
exports.provisionBusinessAndPrimaryOwner = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeProvisionBusinessAndPrimaryOwner)(drivers.dbDriver, drivers.authDirectory, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.repairBusinessOwnerAuth = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeRepairBusinessOwnerAuth)(drivers.dbDriver, drivers.authDirectory, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.syncPosOperation = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeSyncPosOperation)(drivers.dbDriver, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
/** Alias exported for backward compatibility with callers using syncShopOperation */
exports.syncShopOperation = exports.syncPosOperation;
exports.inviteAuthorizedStaff = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeInviteAuthorizedStaff)(drivers.dbDriver, auth, data, drivers.authDirectory), exports.RESOLVED_DEPLOYMENT_REGION);
exports.setTenantStatus = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeSetTenantStatus)(drivers.dbDriver, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.startPlatformAdminSupportSession = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeStartPlatformAdminSupportSession)(drivers.dbDriver, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.endPlatformAdminSupportSession = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeEndPlatformAdminSupportSession)(drivers.dbDriver, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.getPlatformAdminSupportSession = (0, core_1.wrapCallable)((drivers, auth) => (0, core_1.executeGetPlatformAdminSupportSession)(drivers.dbDriver, auth), exports.RESOLVED_DEPLOYMENT_REGION);
exports.resetUserPassword = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeResetUserPassword)(drivers.dbDriver, drivers.authDirectory, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
exports.syncPlatformAdminClaims = (0, core_1.wrapCallable)((drivers, auth) => (0, core_1.executeSyncPlatformAdminClaims)(drivers.authDirectory, auth), exports.RESOLVED_DEPLOYMENT_REGION);
exports.grantPlatformAdminRole = (0, core_1.wrapCallable)((drivers, auth, data) => (0, core_1.executeGrantPlatformAdminRole)(drivers.dbDriver, drivers.authDirectory, auth, data), exports.RESOLVED_DEPLOYMENT_REGION);
const smtpPassSecret = (0, params_1.defineSecret)('SMTP_PASS');
/**
 * Sends a 100% branded SmartMind POS password reset email via custom SMTP
 * (`support@smartmindconcept.com`) using a clean `https://pos.smartmindconcept.com/reset-password?oobCode=...`
 * link so Firebase project IDs and `firebaseapp.com` URLs are never exposed.
 */
exports.requestBrandedPasswordReset = (0, https_1.onCall)({
    region: exports.RESOLVED_DEPLOYMENT_REGION,
    secrets: [smtpPassSecret],
    invoker: 'public',
}, async (request) => {
    const rawEmail = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
    if (!rawEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rawEmail)) {
        throw new https_1.HttpsError('invalid-argument', 'Please provide a valid email address.');
    }
    const smtpPass = (smtpPassSecret.value() || '').trim();
    if (!smtpPass) {
        throw new https_1.HttpsError('failed-precondition', 'Branded email transport is not configured yet (missing SMTP_PASS secret).');
    }
    const serverAdmin = (0, core_1.getOrInitServerAdmin)();
    if (!serverAdmin?.auth) {
        throw new https_1.HttpsError('internal', 'Firebase Admin Auth is not initialized in this environment.');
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
    }
    catch (err) {
        if (err?.code === 'auth/user-not-found') {
            return {
                status: 'ok',
                message: 'If an account exists for that email, a password reset link has been sent.',
            };
        }
        throw new https_1.HttpsError('internal', 'Unable to process password reset request right now.');
    }
    const firebaseLink = await adminAuth.generatePasswordResetLink(rawEmail);
    const parsedUrl = new URL(firebaseLink);
    const oobCode = parsedUrl.searchParams.get('oobCode');
    if (!oobCode) {
        throw new https_1.HttpsError('internal', 'Failed to generate password reset code.');
    }
    const brandedResetUrl = `https://pos.smartmindconcept.com/reset-password?oobCode=${encodeURIComponent(oobCode)}`;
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
});
let cachedLatestRelease = null;
/**
 * Permanent branded "Always Latest" download redirector mounted at
 * https://pos.smartmindconcept.com/download/{windows|mac-arm64|mac-intel|mac|android|ios}
 */
exports.downloadLatestInstaller = (0, https_1.onRequest)({
    region: exports.RESOLVED_DEPLOYMENT_REGION,
    invoker: 'public',
}, async (req, res) => {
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
            const ghRes = await fetch('https://api.github.com/repos/smart25/smartmind-pos/releases/latest', {
                headers: {
                    Accept: 'application/vnd.github+json',
                    'User-Agent': 'SmartMind-POS-Download-Redirector',
                },
            });
            if (ghRes.ok) {
                const data = await ghRes.json();
                if (Array.isArray(data?.assets)) {
                    const parsedAssets = data.assets.map((a) => ({
                        name: String(a.name || ''),
                        browser_download_url: String(a.browser_download_url || ''),
                    }));
                    assets = parsedAssets;
                    cachedLatestRelease = { fetchedAt: now, assets: parsedAssets };
                }
            }
        }
        if (assets && assets.length > 0) {
            let matched;
            if (segment === 'windows' || segment === 'win' || segment === 'exe') {
                matched = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));
            }
            else if (segment === 'mac-arm64' || segment === 'mac-silicon' || segment === 'mac') {
                matched =
                    assets.find((a) => a.name.toLowerCase().endsWith('.dmg') &&
                        a.name.toLowerCase().includes('arm64')) || assets.find((a) => a.name.toLowerCase().endsWith('.dmg'));
            }
            else if (segment === 'mac-intel' || segment === 'mac-x64') {
                matched = assets.find((a) => a.name.toLowerCase().endsWith('.dmg') &&
                    !a.name.toLowerCase().includes('arm64'));
            }
            if (matched?.browser_download_url) {
                res.set('Cache-Control', 'public, max-age=300');
                res.redirect(302, matched.browser_download_url);
                return;
            }
        }
    }
    catch (err) {
        console.error('[downloadLatestInstaller] Failed to resolve latest GitHub release:', err);
    }
    res.redirect(302, fallbackReleasePage);
});
exports.CLOUD_FUNCTIONS_MANIFEST = {
    runtime: 'nodejs22',
    region: exports.RESOLVED_DEPLOYMENT_REGION,
    stagingRegion: core_1.STAGING_FUNCTIONS_REGION,
    productionRegion: core_1.PRODUCTION_FUNCTIONS_REGION,
    projectId: core_1.EXPECTED_FIREBASE_PROJECT_ID,
    firestoreDatabaseId: exports.RESOLVED_FIRESTORE_DATABASE_ID,
    stagingProjectId: core_1.STAGING_FIREBASE_PROJECT_ID,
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
};
//# sourceMappingURL=index.js.map