import { connect, type Socket } from 'node:net'

const CONNECT_TIMEOUT_MS = 5_000

export function connectProviderOwnerPipe(path: string, nonce: string, fd: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    // The child shares this socket's description: an automatic end on EOF would shut it down there too.
    const socket = connect({ path, allowHalfOpen: true })
    const timer = setTimeout(
      () => fail(new Error('Provider owner connection timed out')),
      CONNECT_TIMEOUT_MS
    )
    const fail = (error: Error): void => {
      clearTimeout(timer)
      socket.destroy()
      reject(error)
    }
    socket.once('error', fail)
    socket.once('connect', () => {
      // The header precedes every byte the owner process writes, so the app reads it first.
      socket.write(`${nonce} ${fd}\n`, (error) => {
        if (error) {
          fail(error)
          return
        }
        clearTimeout(timer)
        socket.off('error', fail)
        socket.on('error', () => {})
        resolve(socket)
      })
    })
  })
}
