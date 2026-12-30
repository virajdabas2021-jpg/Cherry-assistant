import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { ReminderItem } from '../shared/actions';

interface RemindersViewProps {
  reminders: ReminderItem[];
  isLoading: boolean;
  onCreateReminder: (title: string, dueAt: string) => Promise<void>;
  onToggleComplete: (id: string, completed: boolean) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
}

type ReminderFilter = 'all' | 'upcoming' | 'completed';

function formatDueTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Scheduled';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function defaultFutureLocalInput(minutesAhead = 30): string {
  const target = new Date(Date.now() + minutesAhead * 60 * 1000);
  const offsetMs = target.getTimezoneOffset() * 60 * 1000;
  return new Date(target.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function RemindersView({
  reminders,
  isLoading,
  onCreateReminder,
  onToggleComplete,
  onDeleteReminder,
}: RemindersViewProps) {
  const [filter, setFilter] = useState<ReminderFilter>('all');
  const [title, setTitle] = useState('');
  const [dueLocal, setDueLocal] = useState(() => defaultFutureLocalInput(30));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = reminders.filter((item) => {
    if (filter === 'upcoming') return !item.completed;
    if (filter === 'completed') return item.completed;
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) {
      setFormError('Enter a short reminder note first.');
      return;
    }
    const parsed = dueLocal ? new Date(dueLocal) : new Date(Date.now() + 30 * 60 * 1000);
    if (Number.isNaN(parsed.getTime())) {
      setFormError('Pick a valid date and time.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onCreateReminder(cleaned, parsed.toISOString());
      setTitle('');
      setDueLocal(defaultFutureLocalInput(30));
    } catch {
      setFormError('Could not save reminder. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const upcomingCount = reminders.filter((r) => !r.completed).length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2 max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight text-[#111827] text-balance">
            Reminders
          </h1>
          <p className="text-[15px] text-[#475569]">
            Say <span className="font-medium text-[#111827]">“Hey Cherry, remind me in 10 minutes…”</span> or add one directly below. CHERRY announces due reminders aloud while active.
          </p>
        </div>
        <span className="text-xs text-[#64748B] tabular-nums shrink-0">
          {upcomingCount} upcoming · {reminders.length - upcomingCount} completed
        </span>
      </div>

      {/* Add reminder form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E6ED] rounded-xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Drink water, call mom, or submit report…"
            className="flex-1 h-11 px-3.5 rounded-lg border border-[#D8DCE3] bg-[#FBFCFD] text-sm text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#D12649] focus:border-transparent"
            maxLength={160}
          />
          <input
            type="datetime-local"
            value={dueLocal}
            onChange={(e) => setDueLocal(e.target.value)}
            className="h-11 px-3 rounded-lg border border-[#D8DCE3] bg-[#FBFCFD] text-sm text-[#111827] font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D12649] focus:border-transparent"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-lg bg-[#D12649] text-white text-sm font-medium hover:bg-[#B31D3D] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving…' : 'Add'}
          </button>
        </div>
        {formError && <p className="text-xs text-[#B31D3D]">{formError}</p>}
      </form>

      {/* Filter tabs + List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E6ED] pb-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#ECEFF4]">
            {(['all', 'upcoming', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                  filter === tab
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#ECEFF4]">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-4 flex items-center justify-between animate-pulse">
                <div className="h-4 w-56 bg-[#ECEFF4] rounded" />
                <div className="h-3 w-24 bg-[#ECEFF4] rounded" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E6ED] rounded-xl py-12 px-6 text-center space-y-1.5">
            <div className="text-sm font-medium text-[#111827]">No reminders in this view</div>
            <p className="text-xs text-[#64748B]">
              Create one above or say “Hey Cherry, 5 minute baad chai ka reminder laga do”.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E6ED] rounded-xl divide-y divide-[#ECEFF4]">
            {filtered.map((item) => {
              const isPast = !item.completed && new Date(item.dueAt).getTime() <= Date.now();
              return (
                <div
                  key={item.id}
                  className="px-4 py-3.5 flex items-center gap-3.5 hover:bg-[#FAFBFC] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onToggleComplete(item.id, !item.completed)}
                    aria-label={item.completed ? 'Mark reminder incomplete' : 'Mark reminder complete'}
                    className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.completed
                        ? 'bg-[#D12649] border-[#D12649] text-white'
                        : 'border-[#CBD5E1] bg-white hover:border-[#D12649]'
                    }`}
                  >
                    {item.completed && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium truncate ${
                        item.completed ? 'line-through text-[#94A3B8]' : 'text-[#111827]'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                      <span>{formatDueTime(item.dueAt)}</span>
                      {isPast && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#B31D3D] font-sans font-medium">Due now</span>
                        </>
                      )}
                      {item.completed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">Done</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteReminder(item.id)}
                    aria-label={`Delete reminder ${item.title}`}
                    className="p-2 rounded-lg text-[#94A3B8] hover:text-[#B31D3D] hover:bg-[#FDF2F4] transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
