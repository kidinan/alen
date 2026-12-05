import { betterAuth, type BetterAuthOptions } from "better-auth";
import { admin, anonymous, bearer } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { pool } from "./db";
import { env } from "./env";

// App users sign in anonymously (no name/phone needed); the Flutter app keeps the bearer token.
// Admins sign in with email + password on the website (cookie session). Role "admin" gates /admin.
export const authOptions = {
  database: pool,
  baseURL: env.appUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: { enabled: true, disableSignUp: true }, // admins are created by script/admin only
  session: {
    expiresIn: 60 * 60 * 24 * 90, // 90 days: a woman in danger must never be logged out at the wrong moment
    updateAge: 60 * 60 * 24,
  },
  // Production: only APP_URL. Development: also the laptop's LAN address (e.g. http://172.16.x.x:3100),
  // so the admin site works when opened by IP from another device on the same Wi-Fi.
  trustedOrigins: (request?: Request) => {
    const origins = [env.appUrl];
    const origin = request?.headers.get("origin");
    if (process.env.NODE_ENV !== "production" && origin && isPrivateDevOrigin(origin)) origins.push(origin);
    return origins;
  },
  // Production: at most 10 new anonymous accounts per IP per hour (stops scripts creating accounts to fake
  // map zones or flood stories). Stored in the database because Vercel runs many short-lived instances.
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
    window: 60,
    max: 100,
    customRules: { "/sign-in/anonymous": { window: 3600, max: 10 }, "/sign-in/email": { window: 900, max: 10 } },
  },
  plugins: [anonymous({ emailDomainName: "anon.alen.invalid" }), bearer(), admin(), nextCookies()],
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);

function isPrivateDevOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    if (u.protocol !== "http:") return false;
    const h = u.hostname;
    return (
      h === "localhost" ||
      h === "127.0.0.1" ||
      /^10\.\d+\.\d+\.\d+$/.test(h) ||
      /^192\.168\.\d+\.\d+$/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(h)
    );
  } catch {
    return false;
  }
}
