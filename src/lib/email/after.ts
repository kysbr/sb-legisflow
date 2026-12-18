import "server-only";
import { after } from "next/server";
import { processOutbox } from "./outbox";

/** Sends the emails an action just queued, after the response has gone back to the user. */
export function sendQueuedEmailsSoon(): void {
  after(async () => {
    try {
      await processOutbox();
    } catch (e) {
      console.error("Email sending failed; the daily run will retry.", e);
    }
  });
}
