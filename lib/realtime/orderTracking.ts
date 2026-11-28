import { createClient } from "@/lib/supabase/client";

export function getOrderTrackingChannelName(orderCode: string): string {
  return `order-tracking:${orderCode.trim().toUpperCase()}`;
}

/**
 * Sends a zero-PII Realtime Broadcast notification for an order code so
 * guest /track viewers refresh immediately without polling intervals.
 */
export async function broadcastOrderUpdate(
  orderCode: string,
  status: string
): Promise<void> {
  const normalized = orderCode.trim().toUpperCase();
  if (!normalized || typeof window === "undefined") return;

  const supabase = createClient();
  const channel = supabase.channel(getOrderTrackingChannelName(normalized));

  try {
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 1500);
      channel.subscribe(async (state) => {
        if (state === "SUBSCRIBED") {
          clearTimeout(timeout);
          try {
            await channel.send({
              type: "broadcast",
              event: "order_updated",
              payload: { order_code: normalized, status },
            });
          } finally {
            resolve();
          }
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
  } catch {
    // Non-fatal: guests still retain focus refresh and manual refresh
  } finally {
    await supabase.removeChannel(channel);
  }
}
