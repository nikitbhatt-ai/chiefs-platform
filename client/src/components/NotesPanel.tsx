import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { MessageSquare, Trash2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { Note } from "@shared/schema";

interface NotesPanelProps {
  entityType: "customer" | "deal" | "quote" | "vehicle" | "work_order";
  entityId: number;
}

function timeAgo(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function NotesPanel({ entityType, entityId }: NotesPanelProps) {
  const [content, setContent] = useState("");
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: notesList = [], isLoading } = useQuery<Note[]>({
    queryKey: ["/api/notes", entityType, entityId],
    queryFn: () => apiRequest("GET", `/api/notes/${entityType}/${entityId}`).then(r => r.json()),
    enabled: !!entityId,
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/notes", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notes", entityType, entityId] });
      setContent("");
    },
    onError: () => toast({ title: "Failed to add note", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/notes/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notes", entityType, entityId] });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    createMutation.mutate({
      entityType,
      entityId,
      content: content.trim(),
      createdBy: user?.displayName || "Unknown",
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Notes list */}
      <div className="space-y-2 max-h-72 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map(i => <div key={i} className="h-14 rounded-lg bg-white/3 animate-pulse" />)}
          </div>
        ) : notesList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <MessageSquare size={20} className="text-zinc-700 mb-2" />
            <div className="text-xs text-zinc-500 font-body">No notes yet</div>
          </div>
        ) : (
          notesList.map(note => (
            <div key={note.id} className="bg-white/3 border border-white/8 rounded-lg p-3 group" data-testid={`note-${note.id}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-body text-zinc-200 leading-relaxed flex-1" style={{ maxWidth: "100%" }}>{note.content}</p>
                <button
                  onClick={() => deleteMutation.mutate(note.id)}
                  className="p-1 text-zinc-700 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
                  data-testid={`button-delete-note-${note.id}`}
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-[10px] font-semibold text-amber-400 font-body">{note.createdBy || "Unknown"}</span>
                <span className="text-[10px] text-zinc-600 font-body">{note.createdAt ? timeAgo(note.createdAt) : ""}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add note form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <Textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Add a note..."
          rows={2}
          className="bg-white/5 border-white/10 text-white text-xs font-body resize-none placeholder:text-zinc-600"
          data-testid="textarea-add-note"
          onKeyDown={e => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              handleSubmit(e as any);
            }
          }}
        />
        <Button
          type="submit"
          size="sm"
          disabled={!content.trim() || createMutation.isPending}
          className="self-end bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold"
          data-testid="button-submit-note"
        >
          <Send size={11} className="mr-1.5" />
          {createMutation.isPending ? "Adding..." : "Add Note"}
        </Button>
      </form>
    </div>
  );
}
