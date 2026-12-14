import { type PluginPopoverProps, type PluginSidebarItemProps, useSubscription } from "@getpaseo/plugin/client";
import { SidebarRow, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { usageWatch } from "../shared/contract";
import { formatUsage, type Usage, type Warned, warnings } from "../shared/usage";

const GB = 2 ** 30;
let latest: Usage | null = null;

function own(usage: Usage | null): string {
  if (!usage || usage.ownBytes === null) return "n/a";
  const used = (usage.ownBytes / GB).toFixed(1);
  return usage.limitBytes === null ? `${used} GB` : `${used} of ${(usage.limitBytes / GB).toFixed(0)} GB`;
}

function Details({ theme }: PluginPopoverProps) {
  const rows: [string, string][] = [
    ["Your memory", own(latest)],
    ["Server RAM used", latest ? `${latest.ramPct}%` : "n/a"],
    ["Server swap used", latest ? `${latest.swapPct}%` : "n/a"],
  ];
  return (
    <View style={{ padding: 16, gap: 8 }}>
      {rows.map(([label, value]) => (
        <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 24 }}>
          <Text style={{ color: theme.colors.foregroundMuted }}>{label}</Text>
          <Text style={{ color: theme.colors.foreground }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function UsageRow({ openPopover }: PluginSidebarItemProps) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const warned = useRef<Warned>({ own: false, ram: false, swap: false });
  const toast = useToast();
  const onEvent = useCallback(
    (event: Usage) => {
      latest = event;
      setUsage(event);
      const { next, messages } = warnings(event, warned.current);
      warned.current = next;
      for (const message of messages) toast.show(message, { variant: "warning", durationMs: 8000 });
    },
    [toast],
  );
  const subscription = useSubscription(usageWatch, {}, onEvent);
  const live = usage !== null && (subscription.status === "live" || subscription.status === "connecting");
  const label = live ? formatUsage(usage) : "RAM n/a";
  return <SidebarRow icon="Gauge" label={label} onPress={() => openPopover(Details)} />;
}
