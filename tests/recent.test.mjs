import test from "node:test";
import assert from "node:assert/strict";
import { recentPages } from "../src/features/messages/recent.js";

test("prefetch joins navigation, evicts older pages and clears pending data on logout", async () => {
  let calls = 0;
  const first = recentPages(async () => [{ id: ++calls }]);
  const next = recentPages();
  const chat = { chat_id: "A", last: { id: 1 } };
  const request = first.load(chat);
  assert.equal(first.load(chat), request);
  await request;
  await first.load(chat);
  assert.equal(calls, 1);
  assert.equal(next.peek("A"), undefined);
  await first.load({ ...chat, last: { id: 2 } });
  assert.equal(calls, 2);
  for (let i = 0; i < 8; i++) first.put(i, [{ id: i }]);
  assert.equal(first.peek("A"), undefined);
  const late = first.load(chat);
  first.clear();
  await late;
  assert.equal(first.peek("A"), undefined);
  assert.equal(first.peek(7), undefined);
});
