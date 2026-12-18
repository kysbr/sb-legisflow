"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormMessage, textareaClass } from "@/components/form";
import { addComment, type CommentState } from "@/lib/comment-actions";

/** Post to a matter's comment thread. Used in the console and the Members Portal. */
export function CommentForm({ matterId, ltn }: { matterId: string; ltn: string }) {
  const [state, action, pending] = useActionState<CommentState, FormData>(addComment, {});
  return (
    <form action={action} className="space-y-2" key={state.ok}>
      <input type="hidden" name="matter_id" value={matterId} />
      <input type="hidden" name="ltn" value={ltn} />
      <label htmlFor="comment" className="sr-only">Add a comment</label>
      <textarea id="comment" name="body" placeholder="Add a comment" className={textareaClass} />
      <FormMessage state={state} />
      <Button type="submit" variant="outline" disabled={pending} className="h-10">
        {pending ? "Posting…" : "Post comment"}
      </Button>
    </form>
  );
}
