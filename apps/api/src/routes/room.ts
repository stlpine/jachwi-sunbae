import { createReadStream } from "node:fs";
import multipart from "@fastify/multipart";
import { NewDefect } from "@jachwi/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Guard } from "../security/guard.ts";
import { checkUpload } from "../security/image-check.ts";
import type { PhotoType, Store } from "../store/store.ts";
import { REFUSAL_STATUS } from "./analyses.ts";
import { requireDevice } from "./device.ts";

// 입주 날 방 상태 점검 (SPEC 7.5, 7.6): photos with the server's time, and the defects
// the user picked. The browser shrinks and re-encodes photos, which drops EXIF and GPS.

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const Params = z.object({ id: z.uuid() });
const PhotoParams = Params.extend({ photoId: z.uuid() });
const DefectParams = Params.extend({ defectId: z.uuid() });
const PhotoQuery = z.object({ step: z.string().regex(/^[a-z-]{1,30}$/) });

export function roomRoutes(store: Store, guard: Guard) {
  return async (app: FastifyInstance) => {
    await app.register(multipart, {
      limits: { files: 1, fileSize: MAX_PHOTO_BYTES, fields: 0 },
    });

    app.post("/analyses/:id/photos", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = Params.safeParse(req.params);
      const query = PhotoQuery.safeParse(req.query);
      if (!params.success || !query.success) return reply.code(400).send({ error: "bad_request" });
      if (!store.get(device, params.data.id)) return reply.code(404).send({ error: "not_found" });
      const admission = guard.admitPhoto(device, req.ip, params.data.id);
      if (!admission.ok) {
        return reply.code(REFUSAL_STATUS[admission.code]).send({ error: admission.code });
      }
      let file: { type: PhotoType; bytes: Buffer } | undefined;
      try {
        const part = await req.file();
        if (!part) return reply.code(400).send({ error: "no_photo" });
        const bytes = await part.toBuffer();
        // The real type and size from the bytes; the declared type is the client's word.
        const check = checkUpload(bytes);
        if (!check.ok) {
          return reply.code(check.error === "too_large" ? 413 : 415).send({ error: check.error });
        }
        file = { type: check.info.type, bytes };
      } catch (err) {
        if (err instanceof app.multipartErrors.RequestFileTooLargeError) {
          return reply.code(413).send({ error: "too_large" });
        }
        if (err instanceof app.multipartErrors.InvalidMultipartContentTypeError) {
          return reply.code(400).send({ error: "no_photo" });
        }
        throw err;
      }
      const photo = store.addPhoto(device, params.data.id, query.data.step, file.type, file.bytes);
      return photo ?? reply.code(404).send({ error: "not_found" });
    });

    app.get("/analyses/:id/photos/:photoId", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = PhotoParams.safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: "bad_request" });
      const file = store.photoFile(device, params.data.id, params.data.photoId);
      if (!file) return reply.code(404).send({ error: "not_found" });
      return (
        reply
          .type(file.mediaType)
          .header("cache-control", "private, max-age=31536000, immutable")
          // An image and nothing else: no type sniffing, no scripts if opened directly.
          .header("x-content-type-options", "nosniff")
          .header("content-security-policy", "default-src 'none'; sandbox")
          .send(createReadStream(file.path))
      );
    });

    app.delete("/analyses/:id/photos/:photoId", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = PhotoParams.safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: "bad_request" });
      if (!store.deletePhoto(device, params.data.id, params.data.photoId)) {
        return reply.code(404).send({ error: "not_found" });
      }
      return reply.code(204).send();
    });

    app.post("/analyses/:id/defects", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = Params.safeParse(req.params);
      const body = NewDefect.safeParse(req.body);
      if (!params.success || !body.success) return reply.code(400).send({ error: "bad_request" });
      if (!guard.admitDefect(params.data.id)) return reply.code(409).send({ error: "too_many" });
      const defect = store.addDefect(device, params.data.id, body.data);
      return defect ?? reply.code(404).send({ error: "not_found" });
    });

    app.delete("/analyses/:id/defects/:defectId", async (req, reply) => {
      const device = requireDevice(req, reply);
      if (!device) return reply;
      const params = DefectParams.safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: "bad_request" });
      if (!store.deleteDefect(device, params.data.id, params.data.defectId)) {
        return reply.code(404).send({ error: "not_found" });
      }
      return reply.code(204).send();
    });
  };
}
