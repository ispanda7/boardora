import { err } from "@/lib/http";
import { listNotifications } from "@/lib/server/notifications";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Lightweight SSE stream; client keeps polling as fallback. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return err(401, "UNAUTHORIZED");

  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastSig = "";

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      const tick = async () => {
        try {
          const payload = await listNotifications(user, { limit: 30 });
          const sig = `${payload.unread}:${payload.items[0]?.id ?? ""}:${payload.items[0]?.created_at ?? ""}`;
          if (sig !== lastSig) {
            lastSig = sig;
            send("notifications", payload);
          } else {
            send("ping", { t: Date.now() });
          }
        } catch {
          send("ping", { t: Date.now() });
        }
      };

      void tick();
      timer = setInterval(() => void tick(), 5_000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        if (timer) clearInterval(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
