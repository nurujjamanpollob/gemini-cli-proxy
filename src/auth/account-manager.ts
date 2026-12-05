import {promises as fs, existsSync} from "node:fs";

import {antigravityCredentialPath, AntigravityTokenStore} from "./antigravity-token-store.js";
import {setupAntigravityAuthentication} from "./antigravity-auth.js";
import {setupAuthentication} from "./auth.js";
import {getCachedCredentialPath} from "../utils/paths.js";
import {clearCachedGoogleAccount, getCachedGoogleAccount} from "../utils/user_account.js";

export type UpstreamProvider = "antigravity" | "code-assist";
export type LogoutTarget = UpstreamProvider | "all";

export interface LogoutResult {
    cleared: Array<string>;
    message: string;
}

export interface AccountStatus {
    antigravity: {
        authenticated: boolean;
        email: string | null;
        credentialPath: string;
    };
    codeAssist: {
        authenticated: boolean;
        email: string | null;
        credentialPath: string;
    };
}

async function removeFileIfExists(filePath: string): Promise<boolean> {
    if (!existsSync(filePath)) {
        return false;
    }
    await fs.unlink(filePath);
    return true;
}

/**
 * Clears cached OAuth credentials for the selected upstream(s).
 */
export async function logout(target: LogoutTarget = "all"): Promise<LogoutResult> {
    const cleared: Array<string> = [];

    if (target === "antigravity" || target === "all") {
        const agyPath = antigravityCredentialPath();
        if (await removeFileIfExists(agyPath)) {
            cleared.push(agyPath);
        }
    }

    if (target === "code-assist" || target === "all") {
        const caPath = getCachedCredentialPath();
        if (await removeFileIfExists(caPath)) {
            cleared.push(caPath);
        }
        await clearCachedGoogleAccount();
    }

    const message = cleared.length > 0
        ? `Logged out. Removed ${cleared.length} credential file(s).`
        : "Already logged out (no cached credentials found).";

    return {cleared, message};
}

/**
 * Logs out of the target upstream and initiates a fresh OAuth sign-in.
 */
export async function switchAccount(
    upstream: UpstreamProvider = "antigravity",
    disableBrowserAuth = false
): Promise<{upstream: UpstreamProvider; email: string | null}> {
    await logout(upstream);

    if (upstream === "code-assist") {
        await setupAuthentication(disableBrowserAuth);
        return {
            upstream,
            email: getCachedGoogleAccount(),
        };
    }

    const store = await setupAntigravityAuthentication(disableBrowserAuth);
    const email = store.email ?? (await store.fetchEmail()) ?? null;
    return {upstream, email};
}

/**
 * Reads current cached authentication status for both upstreams without triggering login.
 */
export async function getAccountStatus(): Promise<AccountStatus> {
    const agyPath = antigravityCredentialPath();
    const agyStore = await AntigravityTokenStore.load();

    const caPath = getCachedCredentialPath();
    const caAuthenticated = existsSync(caPath);
    const caEmail = getCachedGoogleAccount();

    return {
        antigravity: {
            authenticated: agyStore !== null,
            email: agyStore?.email ?? null,
            credentialPath: agyPath,
        },
        codeAssist: {
            authenticated: caAuthenticated,
            email: caEmail,
            credentialPath: caPath,
        },
    };
}
