"use client";

import { createAuthClient } from "better-auth/react";

const authClient = createAuthClient();

export function SignOut() {
  return (
    <button
      className="text-coral underline-offset-2 hover:underline"
      onClick={async () => {
        await authClient.signOut();
        window.location.href = "/admin/login";
      }}
    >
      Sign out
    </button>
  );
}
