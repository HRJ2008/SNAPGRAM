import { db, query } from "../../lib/supabase";
export function signInWithGoogle() {
  return query(
    db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    }),
  );
}

export function requestEmailCode(email) {
  return query(
    db.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }),
  );
}
export async function verifyEmailCode(email, token) {
  const data = await query(db.auth.verifyOtp({ email, token, type: "email" }));
  if (!data?.session?.user) throw new Error("Missing Supabase session");
  // The existing onAuthStateChange subscription opens the inbox.
  return data.session;
}
