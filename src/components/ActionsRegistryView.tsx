import { Play } from 'lucide-react';
import { ACTION_REGISTRY, APPROVED_APPS, type ActionType } from '../shared/actions';

interface ActionsRegistryViewProps {
  enabledActions: Record<Exclude<ActionType, 'none'>, boolean>;
  onToggleAction: (type: Exclude<ActionType, 'none'>) => void;
  onRunSampleCommand: (sampleText: string) => void;
  onQuickOpenCalculator: () => void;
}

export function ActionsRegistryView({
  enabledActions,
  onToggleAction,
  onRunSampleCommand,
  onQuickOpenCalculator,
}: ActionsRegistryViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-[#111827] text-balance">
          Desktop Action Allowlist
        </h1>
        <p className="text-[15px] leading-relaxed text-[#475569]">
          CHERRY only runs predefined, server-validated commands. Arbitrary shell strings and
          unapproved executables are always blocked before execution.
        </p>
      </div>

      {/* Approved Actions Table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#E2E6ED] pb-3">
          <h2 className="text-lg font-semibold text-[#111827]">01. Automation Actions</h2>
          <span className="text-xs text-[#64748B] tabular-nums">
            {Object.values(enabledActions).filter(Boolean).length} of {ACTION_REGISTRY.length} approved
          </span>
        </div>

        <div className="bg-white border border-[#E2E6ED] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6ED] bg-[#F8F9FB] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Windows Target</th>
                <th className="py-3 px-4 font-medium">Prototype Behavior</th>
                <th className="py-3 px-4 font-medium text-right">Enabled</th>
                <th className="py-3 px-4 font-medium text-right">Test</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF4] text-sm">
              {ACTION_REGISTRY.map((action) => {
                const isEnabled = enabledActions[action.type];
                return (
                  <tr key={action.type} className="hover:bg-[#FAFBFC] transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-medium text-[#111827]">{action.label}</div>
                      <div className="text-xs text-[#64748B] mt-0.5 max-w-xs">{action.description}</div>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <code className="text-xs font-mono text-[#334155] break-all">
                        {action.windowsHandler}
                      </code>
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-[#475569]">
                      {action.webBehavior}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`Toggle ${action.label}`}
                        onClick={() => onToggleAction(action.type)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D12649] focus-visible:ring-offset-2 ${
                          isEnabled
                            ? 'bg-[#D12649] border-[#D12649]'
                            : 'bg-[#E2E6ED] border-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                            isEnabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right">
                      <button
                        type="button"
                        disabled={!isEnabled}
                        onClick={() => {
                          if (action.type === 'open_calculator') {
                            onQuickOpenCalculator();
                          } else {
                            onRunSampleCommand(action.sampleVoice.replace(/^hey cherry,\s*/i, ''));
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D8DCE3] text-[#111827] bg-white hover:bg-[#F3F4F6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        Run
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Approved Windows Applications */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#E2E6ED] pb-3">
          <h2 className="text-lg font-semibold text-[#111827]">02. Approved Desktop Applications</h2>
          <span className="text-xs text-[#64748B] tabular-nums">{APPROVED_APPS.length} executables</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {APPROVED_APPS.map((app) => (
            <div
              key={app.id}
              className="bg-white border border-[#E2E6ED] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-[#111827]">{app.name}</div>
                <p className="text-xs text-[#64748B] leading-relaxed">{app.description}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F3F7]">
                <code className="text-[11px] font-mono text-[#475569] truncate">
                  {app.windowsTarget}
                </code>
                <button
                  type="button"
                  disabled={!enabledActions.open_app}
                  onClick={() => onRunSampleCommand(`open ${app.name}`)}
                  className="text-xs font-medium text-[#D12649] hover:text-[#B31D3D] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Test
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
