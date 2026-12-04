import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Store } from "../store/store.ts";
import { requireDevice } from "./device.ts";

// Reading back and updating a device's analyses (SPEC 6: results survive a refresh,
// and "내 기록 링크" opens them on another device).

const Params = z.object({ id: z.uuid() });
const CheckParams = Params.extend({ itemId: z.string().min(1).max(200) });
const Confirmed = z
  .record(z.string().max(40), z.string().max(100))
  .refine((v) => Object.keys(v).length <= 20);
const Check = z.object({ done: z.boolean() });

export function recordRoutes(store: Store) {
  return async (app: FastifyInstance) => {
    app.get("/analyses", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      return store.list(device);
    });

    app.put("/analyses/:id/confirmed", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = Params.safeParse(req.params);
      const body = Confirmed.safeParse(req.body);
      if (!params.success || !body.success) return reply.code(400).send({ error: "bad_request" });
      if (!store.setConfirmed(device, params.data.id, body.data)) {
        return reply.code(404).send({ error: "not_found" });
      }
      return { confirmed: body.data };
    });

    app.put("/analyses/:id/checks/:itemId", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = CheckParams.safeParse(req.params);
      const body = Check.safeParse(req.body);
      if (!params.success || !body.success) return reply.code(400).send({ error: "bad_request" });
      const doneAt = store.setDone(device, params.data.id, params.data.itemId, body.data.done);
      if (doneAt === undefined) return reply.code(404).send({ error: "not_found" });
      return { doneAt };
    });
  };
}
