# Terminal Daemon

The final endpoint probe and `rename` are separate syscalls; POSIX has no rename-if-target-is-inode-X.
This residual race is acceptable only while a daemon never creates sessions on an endpoint it no
longer holds and drains rather than serving after ownership loss (`daemon-server.ts`). Revisit that
invariant before changing endpoint publication or shutdown.
