import { useState, useEffect } from "react";
import { db } from "../../lib/supabase";
export function useSession() {
  const [user, setUser] = useState(db ? undefined : null);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_, session) =>
      setUser(session?.user ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!db || !user?.id) return;
    let active = true;
    async function verify() {
      if (!navigator.onLine || document.hidden) return;
      try {
        const { data, error } = await db.rpc("my_sessions");
        if (
          active &&
          !error &&
          Array.isArray(data) &&
          !data.some((s) => s.current_device)
        ) {
          await db.auth.signOut({ scope: "local" });
          if (active) setUser(null);
        }
      } catch {}
    }
    const timer = setInterval(verify, 120000);
    document.addEventListener("visibilitychange", verify);
    window.addEventListener("online", verify);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("online", verify);
    };
  }, [user?.id]);
  return [user, setUser];
}
