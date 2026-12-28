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
  return [user, setUser];
}
