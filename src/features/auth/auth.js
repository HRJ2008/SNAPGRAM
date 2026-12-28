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
  return query(db.auth.signInWithOtp({ email }));
}
export function verifyEmailCode(email, token) {
  return query(db.auth.verifyOtp({ email, token, type: "email" }));
}
