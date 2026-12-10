// Use one FIFO per direction so subscribe/request ordering preserves recorder ordinals; deliver on microtasks so zero-time golden drains advance no virtual milliseconds.
// Accept the recorder’s scripted client as well as the ordinary fake client.

export const PORT_PAIR_CLIENT_IDENTITY = 'device-token-a'
