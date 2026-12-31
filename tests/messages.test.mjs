import test from "node:test";
import assert from "node:assert/strict";
import { mergeMessages } from "../src/features/messages/messages.js";
import { mergeChats, inboxCursor } from "../src/features/chats/chats.js";
import { validFiles } from "../src/features/media/media.js";
test("fetched pins below the loaded page cannot skip intervening conversations", () => {
  const old = { chat_id: "pinned", activity: 1, unread: true };
  const page = mergeChats(
    [{ chat_id: "latest", activity: 45 }],
    [{ ...old, supplemental: true }],
  );
  assert.equal(inboxCursor(page), 45);
  const next = mergeChats(page, [{ chat_id: "next", activity: 5 }]);
  assert.equal(inboxCursor(next), 5);
  const full = mergeChats(next, [old]);
  assert.equal(inboxCursor(full), 1);
  assert.equal(full.length, 3);
});
test("deduplicate and order realtime, insert and paginated messages", () => {
  const messages = mergeMessages(
    [{ id: 4 }, { id: 5 }],
    [{ id: 4 }, { id: 3 }],
    [{ id: 5 }],
  );
  assert.deepEqual(
    messages.map((m) => m.id),
    [3, 4, 5],
  );
});
test("delayed inbox response cannot resurrect unread state or replace newer messages", () => {
  const old = { chat_id: "test", unread: true, activity: 4 };
  const read = { ...old, unread: false };
  assert.deepEqual(mergeChats([read], [old]), [read]);
  const newer = { ...old, activity: 5 };
  assert.deepEqual(mergeChats([newer], [read]), [newer]);
});
test("support file limits", () => {
  const file = { type: "image/png", size: 5242880 };
  assert.ok(validFiles([file, file, file]));
  assert.ok(!validFiles([file, file, file, file]));
  assert.ok(!validFiles([{ ...file, size: 5242881 }]));
  assert.ok(!validFiles([{ ...file, type: "image/svg+xml" }]));
});
