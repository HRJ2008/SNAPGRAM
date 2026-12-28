import { db, query } from "../../lib/supabase";
export function authenticate({ email, password, display }, signup) {
  const credentials = { email, password };
  return query(
    signup
      ? db.auth.signUp({
          ...credentials,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: display.trim() },
          },
        })
      : db.auth.signInWithPassword(credentials),
  );
}
