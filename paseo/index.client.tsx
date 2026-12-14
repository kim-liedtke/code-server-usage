import type { PluginClientContext } from "@getpaseo/plugin/client";
import { UsageRow } from "./client/row";

export default function contribute(client: PluginClientContext) {
  return client.addSidebarFooterItem({ id: "usage", title: "Resource usage", Component: UsageRow });
}
