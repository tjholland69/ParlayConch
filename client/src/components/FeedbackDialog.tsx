import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { FEEDBACK_KINDS, FEEDBACK_MAX, type FeedbackInput } from "@shared/feedback";

/** The server's own wording, from an error like `400: {"message":"…"}`. */
function reason(err: Error): string {
  try {
    return JSON.parse(err.message.replace(/^\d+: /, "")).message;
  } catch {
    return "Couldn't send your feedback. Check your connection and try again.";
  }
}

export function FeedbackDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const [kind, setKind] = useState<FeedbackInput["kind"]>("bug");
  const [message, setMessage] = useState("");
  const [canReply, setCanReply] = useState(false);

  const send = useMutation({
    mutationFn: () => {
      const page = window.location.pathname;
      const input: FeedbackInput = { kind, message, canReply, ...(/^\/[\w\-/]{0,199}$/.test(page) ? { page } : {}) };
      return apiRequest("POST", "/api/feedback", input);
    },
    onSuccess: () => {
      toast({ title: "Thanks! Your feedback was sent." });
      setMessage("");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!send.isPending) { send.reset(); onOpenChange(next); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Send feedback</DialogTitle>
          <DialogDescription>We also get the page you're on, your browser type and your account ID.</DialogDescription>
        </DialogHeader>
        <form id="feedback-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kind of feedback">
            {FEEDBACK_KINDS.map((k) => (
              <Button
                key={k.value} type="button" size="sm" role="radio" aria-checked={kind === k.value}
                variant={kind === k.value ? "default" : "outline"} onClick={() => setKind(k.value)}
                data-testid={`feedback-kind-${k.value}`}
              >
                {k.label}
              </Button>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="feedback-message">{kind === "bug" ? "What happened?" : "What's on your mind?"}</Label>
            <Textarea
              id="feedback-message" rows={6} maxLength={FEEDBACK_MAX} value={message}
              onChange={(e) => setMessage(e.target.value)} data-testid="input-feedback"
            />
          </div>
          <div className="flex items-center gap-3">
            <Switch id="feedback-reply" checked={canReply} onCheckedChange={setCanReply} />
            <Label htmlFor="feedback-reply">OK to reply to my account email</Label>
          </div>
          {send.isError && <p role="alert" className="text-sm text-destructive">{reason(send.error)}</p>}
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={send.isPending}>Cancel</Button>
          <Button type="submit" form="feedback-form" disabled={message.trim().length < 5 || send.isPending} data-testid="button-send-feedback">
            {send.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
