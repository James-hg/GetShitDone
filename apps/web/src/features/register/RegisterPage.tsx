"use client";

import { RegisterForm } from "./RegisterForm";
import { useInvitationToken } from "./useInvitationToken";

export function RegisterPage() {
  const token = useInvitationToken();

  return (
    <>
      <h1>Create your account</h1>
      {token === null && (
        <p>
          You need an invitation link to create an account. Open the link you
          were sent, or ask for a new one.
        </p>
      )}
      {/* The key starts the form afresh when a different link is opened. */}
      {token && <RegisterForm key={token} invitationToken={token} />}
    </>
  );
}
