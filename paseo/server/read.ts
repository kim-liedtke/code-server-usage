import { readFile } from "node:fs/promises";
import { sample, type Usage } from "../shared/usage";

export function readUsage(): Promise<Usage> {
  return sample((path) => readFile(path, "utf8"));
}
