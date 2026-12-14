import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readUsage } from "./server/read";
import { usageWatch } from "./shared/contract";
import { REFRESH_MS } from "./shared/usage";

export default function contribute(server: PluginServerContext) {
  server.handle(usageWatch, (_input, { push }) => {
    const send = () => {
      readUsage().then(push).catch((error) => console.error("usage.watch", error));
    };
    send();
    const timer = setInterval(send, REFRESH_MS);
    return () => clearInterval(timer);
  });
  return () => {};
}
