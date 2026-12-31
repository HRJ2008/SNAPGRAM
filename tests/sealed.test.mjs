import test from "node:test";
import assert from "node:assert/strict";
import { createDevice, seal, unseal } from "../src/features/messages/sealed.js";
test("only enrolled devices open authenticated texts in the original chat", () => {
  const a = createDevice(),
    b = createDevice(),
    c = createDevice();
  const members = [
    { member: "a", pub: a.pub },
    { member: "b", pub: b.pub },
  ];
  const { packet, nonce } = seal(
    a,
    members,
    "room",
    "a",
    "नमस्ते private message",
  );
  const m = {
    chat_id: "room",
    sender_id: "a",
    client_id: nonce,
    envelope: packet,
  };
  assert.equal(unseal(a, m), "नमस्ते private message");
  assert.equal(unseal(b, m), "नमस्ते private message");
  assert.throws(() => unseal(c, m));
  assert.throws(() => unseal(b, { ...m, chat_id: "other" }));
  assert.throws(() =>
    seal(a, [...members, { member: "c", pub: null }], "room", "a", "hello"),
  );
  assert.equal(JSON.stringify(packet).includes("private message"), false);
});
