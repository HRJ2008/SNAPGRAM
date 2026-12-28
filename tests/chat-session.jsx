import { useState } from "react";

// Supply a session only in isolated chat component tests.
export function useSession() {
  return useState({ id: "local" });
}
