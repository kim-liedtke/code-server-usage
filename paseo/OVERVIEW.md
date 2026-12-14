# Resource usage

Shows three numbers in a row at the bottom of the sidebar: the memory that your Paseo agents use (without inactive file cache) against your soft limit, the RAM that the server uses, and the swap that the server uses. Press the row to see the three values one by one.

The plugin warns once when your memory use reaches 80% of your limit, when the server RAM reaches 90%, and when the swap reaches 50%.

## How it works

The daemon side reads `/proc/self/cgroup`, the `memory.current`, `memory.stat` and `memory.high` files of that cgroup, and `/proc/meminfo` every 15 seconds. It needs Linux with cgroup v2. It sends nothing outside the daemon and stores nothing.
