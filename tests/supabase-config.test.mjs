import test from "node:test";
import assert from "node:assert/strict";
import { publicConfig } from "../src/lib/supabase-config.js";

test("build config accepts a public project URL with a trailing slash", () => {
  const config = publicConfig({
    VITE_SUPABASE_URL: " https://snapgram.test/ ",
    VITE_SUPABASE_PUBLISHABLE_KEY: " sb_publishable_fixture ",
  });
  assert.deepEqual(config.invalid, []);
  assert.equal(config.url, "https://snapgram.test");
  assert.equal(config.key, "sb_publishable_fixture");
});

test("missing, unsafe or misplaced settings report names without returning values", () => {
  const missing = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];
  for (const env of [
    {},
    { VITE_SUPABASE_URL: " ", VITE_SUPABASE_PUBLISHABLE_KEY: " " },
    {
      VITE_SUPABASE_URL: "https://snapgram.test/rest/v1",
      VITE_SUPABASE_PUBLISHABLE_KEY: "private",
    },
    {
      VITE_SUPABASE_URL: "http://snapgram.test",
      SUPABASE_ACCESS_TOKEN: "private",
    },
  ]) {
    assert.deepEqual(publicConfig(env), { invalid: missing });
  }
});
