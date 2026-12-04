import type { FastifyReply, FastifyRequest } from "fastify";
import { deviceKey } from "../store/store.ts";

// Every record belongs to the device whose token comes as "Authorization: Bearer
// <token>". The browser makes the token (128 random bits, base64url) and keeps it.
const TOKEN = /^Bearer ([A-Za-z0-9_-]{22,64})$/;

// The device key, or null after replying 401.
export function requireDevice(req: FastifyRequest, reply: FastifyReply): string | null {
  const token = req.headers.authorization?.match(TOKEN)?.[1];
  if (token) return deviceKey(token);
  void reply.code(401).send({ error: "no_device" });
  return null;
}
