import nacl from "tweetnacl";
import { deviceDB } from "./deviceStore.js";
import { db, query } from "../../lib/supabase.js";

const enc = new TextEncoder(),
  dec = new TextDecoder();
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const bytes = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
export function createDevice() {
  const pair = nacl.box.keyPair();
  return { secret: pair.secretKey, pub: b64(pair.publicKey) };
}
export async function localDevice(user) {
  const tx = (await deviceDB()).transaction("keys", "readwrite");
  let device = await tx.store.get(user);
  if (!device) {
    device = createDevice();
    await tx.store.put(device, user);
  }
  await tx.done;
  return device;
}
export async function registerDevice(user) {
  const device = await localDevice(user);
  await query(db.rpc("register_text_device", { device_key: device.pub }));
  return device;
}
export async function participants(user, chat) {
  await registerDevice(user);
  return query(db.rpc("text_recipients", { target: chat }));
}
export function trustKey(user, chat) {
  return user + ":" + chat;
}
export function seal(device, members, chat, user, body) {
  if (
    !members.length ||
    members.some((m) => !m.pub) ||
    !members.some((m) => m.member === user && m.pub === device.pub)
  )
    throw Error("Missing device");
  const nonce = crypto.randomUUID();
  const clear = enc.encode(JSON.stringify([chat, user, nonce, body]));
  const boxes = {};
  const key = nacl.randomBytes(nacl.secretbox.keyLength);
  const iv = nacl.randomBytes(nacl.secretbox.nonceLength);
  const data = b64(nacl.secretbox(clear, iv, key));
  for (const { pub } of members) {
    const n = nacl.randomBytes(nacl.box.nonceLength);
    boxes[pub] = [b64(n), b64(nacl.box(key, n, bytes(pub), device.secret))];
  }
  key.fill(0);
  return {
    nonce,
    packet: { v: 1, from: device.pub, boxes, iv: b64(iv), data },
  };
}
export function unseal(device, message) {
  const packet = message.envelope;
  if (packet?.v !== 1 || !packet.boxes[device.pub])
    throw Error("No key for this device");
  const [n, cipher] = packet.boxes[device.pub];
  const key = nacl.box.open(
    bytes(cipher),
    bytes(n),
    bytes(packet.from),
    device.secret,
  );
  if (!key) throw Error("Invalid box");
  const clear = nacl.secretbox.open(bytes(packet.data), bytes(packet.iv), key);
  key.fill(0);
  if (!clear) throw Error("Invalid text");
  const [chat, sender, id, text] = JSON.parse(dec.decode(clear));
  if (
    chat !== message.chat_id ||
    sender !== message.sender_id ||
    id !== message.client_id ||
    typeof text !== "string"
  )
    throw Error("Incorrect context");
  return text;
}
