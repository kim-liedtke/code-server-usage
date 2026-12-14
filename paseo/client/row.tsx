import { type PluginPopoverProps, type PluginSidebarItemProps, useSubscription } from "@getpaseo/plugin/client";
import { SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { usageWatch } from "../shared/contract";
import { formatUsage, type Usage, type Warned, warnings } from "../shared/usage";

const GB = 2 ** 30;
const RETRY_MS = 15000;
let latest: Usage | null = null;
const warnedByHost = new Map<string, Warned>();

function own(usage: Usage | null): string {
  if (!usage || usage.ownBytes === null) return "n/a";
  const used = (usage.ownBytes / GB).toFixed(1);
  return usage.limitBytes === null ? `${used} GB` : `${used} of ${(usage.limitBytes / GB).toFixed(0)} GB`;
}

function Details({ theme, host }: PluginPopoverProps) {
  const rows: [string, string][] = [
    ["Your memory", own(latest)],
    ["Server RAM used", latest ? `${latest.ramPct}%` : "n/a"],
    ["Server swap used", latest ? `${latest.swapPct}%` : "n/a"],
  ];
  return (
    <View style={{ padding: 16, gap: 8 }}>
      <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>{host.label}</Text>
      {rows.map(([label, value]) => (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 24 }}>
          <Text style={{ color: theme.colors.foregroundMuted }}>{label}</Text>
          <Text style={{ color: theme.colors.foreground }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function UsageRow({ openPopover, host }: PluginSidebarItemProps) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [attempt, setAttempt] = useState(0);
  const toast = useToast();
  const onEvent = useCallback(
    (event: Usage) => {
      latest = event;
      setUsage(event);
      const previous = warnedByHost.get(host.id) ?? { own: false, ram: false, swap: false };
      const { next, messages } = warnings(event, previous);
      warnedByHost.set(host.id, next);
      for (const message of messages) toast.show(message, { variant: "warning", durationMs: 8000 });
    },
    [toast, host.id],
  );
  const subscription = useSubscription(usageWatch, { attempt }, onEvent);
  const stopped = subscription.status === "error" || subscription.status === "closed";
  useEffect(() => {
    if (!stopped) return;
    const timer = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
    return () => clearTimeout(timer);
  }, [stopped, attempt]);
  const label = usage !== null && !stopped ? formatUsage(usage) : "RAM n/a";
  return <SidebarRow icon="Gauge" label={label} onPress={() => openPopover(Details)} />;
}
